"""spell_quart:  a Python spell program served as a web app, on Quart (epic python-target P20).

- A program compiled to `py` runs on the server, a game per visitor (`SpellSessions`).
- Its page draws it in javascript, with its drawing half, `<Project>.elements.spell.js` (`page_html()`):
  from the state sent down a WebSocket, clicks going back up it.
- Compiling to `py` writes the app itself beside the program, `<Project>.app.py`:  its routes, spelled out.
"""

from spell_quart.page import ASSETS_URL, assets_folder, built_folder, fresh, page_html, send_built
from spell_quart.sessions import (
    VISITOR_COOKIE,
    VISITOR_HOLD_SECONDS,
    SpellSessions,
    Visit,
    remember_visitor,
    visitor_of,
)

__all__ = [
    "ASSETS_URL",
    "VISITOR_COOKIE",
    "VISITOR_HOLD_SECONDS",
    "SpellSessions",
    "Visit",
    "assets_folder",
    "built_folder",
    "fresh",
    "page_html",
    "remember_visitor",
    "send_built",
    "visitor_of",
]
