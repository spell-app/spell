"""A game per visitor, a page per WebSocket:  what a spell app's `/ws` route serves.

```python
sessions = SpellSessions(HERE / "Solitaire.spell.py")

@app.websocket("/ws")
async def ws():
    await sessions.serve(websocket, visitor_of(websocket))
```

- A VISITOR is a browser, named by a cookie (`visitor_of()`, `remember_visitor()`).
  - Each plays their own game:  the program runs once for them, on a core of their own (`using_core()`).
  - Their tabs share it:  a click in one shows in every one.
  - Their game lives in this process's memory:  a restart ends it.
  - Once they've LEFT, their game goes (`let_go_of_the_departed()`, epic data I156):
    - left:  no page of theirs open, and nothing from them for `VISITOR_HOLD_SECONDS`
    - looked for as each new visitor comes, so the app holds only who's been here lately
    - what their program saved is sent first, never dropped
    - coming back after that, they start a new game, as a new visitor does
- The program's own start runs with its pauses skipped:  no page draws it yet, so they'd only delay the first one.
- Each page, a tab, gets the whole state when it opens, then a patch after each of its messages,
  and at each pause (`core.before_pause`):  so a game animates.
- What a person pressed runs one at a time, through the visitor's queue (`PageSession.enter()`):
  the loop goes on reading, so a repeat is ignored, and only the latest click waits.
- A dialog the program shows (`alert`, `confirm`, `prompt` ...) is asked of the page that sent the last message,
  what changed sent first:  it shows Spell UI's own, and answers up the same socket (`spell_core.ui_methods`).
  - That page closing answers it as a cancel:  `None`.
- What a visitor's program saves is sent off the loop, so nobody else waits for it (epic data P62).
  - Their last page closing waits until theirs are sent, and the app stopping until everyone's (`saves_sent()`).
- A message that fails is logged, and the page goes on:
  it's sent `{"error": "ValueError: ...", "message": {...}}`, which its console shows as `< ERROR  >`.
"""

import asyncio
import json
import logging
import os
import secrets
import time
from collections.abc import Awaitable, Callable
from pathlib import Path
from typing import Any, Protocol

from spell_core.core import Core, using_core
from spell_core.page import PageSession
from spell_core.run import run_program
from spell_core.ui_methods import PageAsks

# What an error frame names its message by:  `{"error": "ValueError: ..."}` -- the javascript core's `ERROR_KEY`.
ERROR_KEY = "error"

# The cookie naming a visitor:  see `visitor_of()`.
VISITOR_COOKIE = "spell-visitor"

# How long a visitor's game is kept after their last page closes, in seconds:  5 minutes.
# - In line with the javascript side, which holds a list nothing reads for 5 minutes before letting it go.
# - Long enough for a reload, a dropped connection, or a phone's tab coming back from the background.
VISITOR_HOLD_SECONDS = 5 * 60

log = logging.getLogger("spell_quart")


class Socket(Protocol):
    """What `serve()` needs of a WebSocket:  Quart's `websocket`."""

    async def send(self, data: str) -> None:
        """Send the page `data`, JSON text."""
        ...

    async def receive(self) -> str | bytes:
        """The page's next message, once it comes."""
        ...


class Visit:
    """One visitor's game:  their core, the program's top level as it ran for them, and their pages."""

    def __init__(self, core: Core, names: dict[str, Any]) -> None:
        """A visit to the program that ran on `core`, its top level `names`."""
        self.core = core
        self.names = names
        # each open page:  its session (its own ids), and how to send it something
        self.pages: list[tuple[PageSession, Callable[[str], Awaitable[None]]]] = []
        # the page that sent the last message:  the one a dialog is asked of
        self.asking: Callable[[str], Awaitable[None]] | None = None
        # the program's dialogs, asked of the page (`core.ask_page`)
        self.asks = PageAsks(self.send_question)
        core.ask_page = self.asks.ask
        # when they were last heard from:  a page opening, a message, a page closing (`time.monotonic()`)
        self.last_seen = time.monotonic()

    def seen(self) -> None:
        """SIDE EFFECT:  the visitor was heard from just now."""
        self.last_seen = time.monotonic()

    def has_left(self, hold: float) -> bool:
        """Has the visitor left?  No page open, and nothing heard from them for `hold` seconds."""
        return not self.pages and time.monotonic() - self.last_seen >= hold

    async def send_changes(self) -> None:
        """SIDE EFFECT:  send each page what changed since it was last sent anything, if anything did."""
        for page, send in list(self.pages):
            patch = page.writer.patch()
            if patch:
                await send(json.dumps(patch, ensure_ascii=False))

    async def saves_sent(self) -> None:
        """Wait until what this visitor's program saved is sent, off the loop."""
        with using_core(self.core):
            await self.core.saves_sent()

    async def send_question(self, frame: dict[str, Any]) -> None:
        """SIDE EFFECT:  ask the page that sent the last message `frame`, a dialog, once it has what changed so far.

        - No page open:  answered at once as a cancel.
        """
        await self.send_changes()
        pages = [send for _, send in self.pages]
        send = self.asking if self.asking in pages else (pages[-1] if pages else None)
        if send is None:
            self.asks.give_up()
            return
        await send(json.dumps(frame, ensure_ascii=False))


class SpellSessions:
    """The visitors of a program compiled to `py`, each with their own game:  see the module's docs."""

    def __init__(
        self, program: str | Path, seed: int | None = None, pauses: bool = True, hold: float = VISITOR_HOLD_SECONDS
    ) -> None:
        """The visitors of `program`.

        - `seed`:  where every visitor's random numbers start, so each is dealt the same game, e.g. in a test.
          Left out:  `$SPELL_SEED`, if it's set;  else a different game each.
        - `pauses`:  do pauses wait?  Off in a test, where only what changes matters.
        - `hold`:  how long, in seconds, a visitor's game is kept once they've gone (`VISITOR_HOLD_SECONDS`).
        """
        self.program = Path(program)
        named = os.environ.get("SPELL_SEED")
        self.seed = seed if seed is not None else int(named) if named else None
        self.pauses = pauses
        self.hold = hold
        self.visits: dict[str, Visit] = {}

    async def visit(self, visitor: str) -> Visit:
        """`visitor`'s game:  the program, run for them the first time they come, or come back after leaving.

        - SIDE EFFECT:  a new visitor's coming lets go of those who've left (`let_go_of_the_departed()`).
        """
        visit = self.visits.get(visitor)
        if visit is None:
            await self.let_go_of_the_departed()
            core = Core()
            with using_core(core):
                # in a thread:  the program's top level may run `asyncio.run()`, which this loop can't;
                # its pauses skipped:  no page is drawing it yet, so its opening (Solitaire's deal) would only
                # keep the visitor waiting behind the loading card, ~7s
                names = await asyncio.to_thread(run_program, self.program, self.seed, False)
            # pauses wait from here on:  a click's animation shows
            core.pauses = self.pauses
            visit = Visit(core, names)
            core.before_pause.append(visit.send_changes)
            self.visits[visitor] = visit
        visit.seen()
        return visit

    async def let_go_of_the_departed(self) -> None:
        """SIDE EFFECT:  forget the game of each visitor who's left (`Visit.has_left()`), once what it saved is sent.

        - A save that fails is reported as any is (the core's `report()`), never dropped silently.
        - Back while their saves were being sent:  kept.
        """
        for visitor, visit in list(self.visits.items()):
            if not visit.has_left(self.hold):
                continue
            await visit.saves_sent()
            if visit.has_left(self.hold) and self.visits.get(visitor) is visit:
                del self.visits[visitor]

    async def saves_sent(self) -> None:
        """Wait until every visitor's saves are sent:  what a spell app does as it stops (`app.after_serving`)."""
        await asyncio.gather(*(visit.saves_sent() for visit in list(self.visits.values())))

    async def serve(self, socket: Socket, visitor: str) -> None:
        """Serve one page of `visitor`'s over `socket`, until it closes:  see the module's docs."""
        visit = await self.visit(visitor)
        # the connection itself, not Quart's `websocket`, which means whichever page's code is running:
        # another tab's click sends this page its changes, from that tab's task
        connection = socket._get_current_object() if hasattr(socket, "_get_current_object") else socket
        with using_core(visit.core):
            page = PageSession(visit.names)

            async def send(data: str) -> None:
                await connection.send(data)

            await send(json.dumps(page.state(), ensure_ascii=False))
            visit.pages.append((page, send))
            try:
                while True:
                    message = json.loads(await socket.receive())
                    visit.seen()
                    # the answer to a dialog the program asked of this page:  its action, waiting, goes on
                    if visit.asks.answered(message):
                        continue
                    visit.asking = send
                    if page.is_action(message):
                        # through the queue, not waited for here:  the next click must be read while this one runs

                        async def ended(error: BaseException | None, message: dict[str, Any] = message) -> None:
                            if error:
                                log.error("spell_quart:  the page's message %r failed", message, exc_info=error)
                                await send(
                                    json.dumps({ERROR_KEY: f"{type(error).__name__}: {error}", "message": message})
                                )
                            await visit.send_changes()

                        page.enter(message, ended)
                        continue
                    try:
                        await page.run_async(message)
                    except Exception as error:
                        log.exception("spell_quart:  the page's message %r failed", message)
                        # the page shows it in its console, `< ERROR  >`:  see `connectPage()` in the core's `page.ts`
                        await send(json.dumps({ERROR_KEY: f"{type(error).__name__}: {error}", "message": message}))
                    await visit.send_changes()
            finally:
                visit.pages.remove((page, send))
                visit.seen()
                if visit.asking is send:
                    visit.asking = None
                    visit.asks.give_up()
                if not visit.pages:
                    await visit.saves_sent()


def visitor_of(request: Any) -> str:
    """The visitor `request` (or `websocket`) comes from, by their cookie:  a new name if they have none."""
    return request.cookies.get(VISITOR_COOKIE) or secrets.token_urlsafe(16)


def remember_visitor(response: Any, visitor: str) -> Any:
    """SIDE EFFECT:  `response` sets the visitor's cookie, so their next request names them.  Returns `response`."""
    response.set_cookie(VISITOR_COOKIE, visitor, httponly=True, samesite="Lax")
    return response
