"""`core.message()`:  what the core says to the person running a program, in its language (epic spanish, P12).

```python
core.use_messages({"cant-draw": "⚠ {type} no se puede dibujar"})
core.message("cant-draw", type="Carta")  # "⚠ Carta no se puede dibujar"
```

- The twin of the JavaScript core's `messages.ts`, with the same keys and words:  `MESSAGES` is its `CORE_MESSAGES`.
  - Both read `messages.expected.json5`, with the JavaScript core's tests (`tests/core/`), so they can't drift apart.
- English is built in;  another language's words come from the program's words file, `<Project>.py.<lang>.json5`,
  its `messages`, loaded by `core.load_words()`.
- A key the words don't have, or no words at all:  English.
- ONLY what a person running the program sees:  a test's lines, a drawing's stand-in.
  What a programmer sees stays English:  errors, a property's type warnings, `draw() failed` on the console.

| Key | Where it shows | Placeholders |
| --- | --- | --- |
| `expect-passed` | a test's ✅ line, `expect` | `what`, `expected` |
| `expect-failed` | a test's ❌ line, `expect` | `what`, `expected`, `actual` |
| `expect-truthy` | what `expect x` with no value expects | |
| `test-step` | a `to test ...` method's ▶️ line, each statement | `step` |
| `test-threw` | a test that threw | `test` |
| `cant-draw` | the stand-in on the page for a thing whose drawing failed | `type` |
| `waiting` | the stand-in on the page for a value that hasn't answered yet | |
| `value-failed` | the stand-in on the page for a value that couldn't be read, why in its tooltip | |
| `confirm-default` | `confirm` with no page, e.g. `spell run`:  the question and its answer | `question` |
| `dialog-ok`, `dialog-cancel` | a modal's button that just closes it, `<action ok />`:  the page's | |
| `choose-thing`, `choose-things` | `choose`'s question when none is written:  `Choose a card` | `thing`, `things` |
| `choose-up-to`, `choose-between` | the same, for a count:  `Choose up to 2 cards` | `most`, `least`, `things` |
| `color-names` | `choose a color`'s rows:  Spell UI's 13 colors, red to black, by commas | |
| `drop-event` | the event a page sends as a thing is dropped on a list:  the JavaScript core's, so far | `thing` |
| `dragged-over-event` ... `dropped-event` | the page events a list's element sends in a drag:  the page's | |
| `file-dragged-over-event` ... `folder-dropped-event` | the same, for files from the desktop:  the page's | |
| `undo`, `redo` | an app's Edit menu with nothing to undo or redo | |
| `undo-step`, `redo-step` | an app's Edit menu, naming the step (`Undo Turn Card`) | `step` |
| `write-refused` | the notice when a place refuses a change:  the JavaScript core's, so far | `thing` |
| `write-refused-role` | the same, refused as your role can't write:  the JavaScript core's, so far | `thing` |
| `write-refused-taken-down` | the same, refused as Spell took it down:  the JavaScript core's, so far | `thing` |
| `write-refused-editor` | the same, as it takes an editor:  JS core's | `thing` |
| `write-refused-manager` | the same, as it takes a manager:  JS core's | `thing` |
| `write-refused-owner` | the same, as it's someone else's:  JS core's | `thing` |
| `write-refused-full` | the same, as a sign-up sheet's place is taken:  JS core's | `thing` |
| `write-refused-not-listed` | the same, as a sign-up sheet's list doesn't name you:  JS core's | `thing` |
| `write-refused-used-up` | the same, as you've asked for every invitation you have:  JS core's | `thing` |
| `write-retry`, `write-show-me` | that notice's buttons:  the JavaScript core's, so far | |
| `room-out-of-date`, `room-reload` | a page left open across a new version:  the JavaScript core's | |
| `number-sent-as-other-text` | a number field that sent other text:  JS core's | `field`, `value` |
| `write-merged` | the notice when a merge kept yours:  the JavaScript core's, so far | `thing`, `field`, `theirs` |
| `write-use-theirs` | that notice's button:  the JavaScript core's, so far | |
| `write-lost`, `write-use-mine` | your long text replaced:  the JavaScript core's | `thing`, `field`, `mine` |
| `write-deleted`, `write-restore` | what you were changing deleted:  the JavaScript core's | `thing` |
| `stream-away` | a place that tells of its changes is away:  the JavaScript core's | `place` |
| `write-changed-under-draft` | someone else changed what a draft is a copy of:  the JavaScript core's | `thing` |
| `guest-person` | what someone with no name is called:  the JavaScript core's | `number` |
| `sign-in-signed-out`, `sign-in-signing`, `sign-in-as` | signing in to a place:  the JavaScript core's | `place` |
| `sign-in-ended`, `sign-in-failed`, `sign-in-who` | the same | `name`, `why` |
| `sign-in`, `sign-out` | its buttons | |
| `page-previous`, `page-next`, `page-number` | a list read a page at a time:  the JavaScript core's | `page` |
| `page-number-of`, `page-showing`, `page-showing-more` | its footer:  the same | `pages`, `first`, `last`, `count` |
| `page-size` | its footer's page size:  the same | |
| `sign-in-as-spell`, `sign-in-spell-signed-out` | a Spell account's:  the JavaScript core's | `place`, `name` |
| `sign-in-cloud-signed-out` | the cloud's, nobody signed in:  the JavaScript core's | `place` |
| `sign-in-check-email` | the same, waiting for its link or code | `email` |
| `sign-in-email`, `sign-in-email-me`, `sign-in-code` | its fields and button | |
| `sign-in-password`, `sign-in-password-set`, `sign-in-password-change` | a Spell account's password:  the JS core's | |
| `sign-in-password-current`, `-new`, `-save`, `-cancel`, `-saved` | setting one:  the JS core's | |
| `sign-in-abuse` | where to report abuse, on a Spell account's bar:  the JavaScript core's | `contact` |
| `sign-in-bluesky`, `sign-in-link-bluesky` | a Spell account's Bluesky buttons:  the JavaScript core's | |
| `sign-in-linked` | a Spell account linked to Bluesky:  the JavaScript core's | `handle` |
| `sign-in-not-linked`, `sign-in-taken-down`, `sign-in-linked-elsewhere` | why Bluesky didn't sign in:  JS core's | |
| `site-no-such-page`, `site-create-page`, `site-create-it` | a site's not found page:  JS core's | |
| `site-page-waiting` | a page a site lists that isn't made yet:  JS core's | |
| `camera-missing`, `microphone-missing` | a camera or microphone named that the device lacks:  JS core's | `name` |
| `site-page-failed`, `site-page-failed-why` | a site's error page:  JS core's | `page`, `why` |
| `table-edit` | the undo step of an editable table's change:  JS core's | |
| `file-*` | a file a person picks (epic `editor` P41):  the JavaScript core's | `file` |
| `language` | the program's language, `en`:  what dates are said in (`date_methods.py`) | |
| `duration-ago`, `duration-from-now` | a date as how long ago or from now:  `in 2 days, 3 hours` | `time` |
"""

import re

# The core's messages in English, by key:  each `{name}` is filled in by `message()`.
MESSAGES: dict[str, str] = {
    "expect-passed": "As expected {what} is {expected}",
    "expect-failed": "Unexpected: {what} should be {expected} but is actually {actual}",
    "expect-truthy": "truthy",
    "test-step": "▶️ Executing   {step}",
    "test-threw": "Error in test {test}:",
    "cant-draw": "⚠ {type} can't draw",
    "waiting": "…",
    "value-failed": "⚠",
    "confirm-default": "{question} (yes)",
    "dialog-ok": "OK",
    "dialog-cancel": "Cancel",
    "choose-thing": "Choose {thing}",
    "choose-things": "Choose {things}",
    "choose-up-to": "Choose up to {most} {things}",
    "choose-between": "Choose {least} to {most} {things}",
    "color-names": "Red, Orange, Yellow, Olive, Green, Teal, Blue, Violet, Purple, Pink, Brown, Grey, Black",
    "drop-event": "{thing}-drop",
    "dragged-over-event": "ui-dragged-over",
    "dragged-out-event": "ui-dragged-out",
    "dropped-event": "ui-dropped",
    "file-dragged-over-event": "ui-file-dragged-over",
    "file-dragged-out-event": "ui-file-dragged-out",
    "file-dropped-event": "ui-file-dropped",
    "folder-dropped-event": "ui-folder-dropped",
    "undo": "Undo",
    "undo-step": "Undo {step}",
    "redo": "Redo",
    "redo-step": "Redo {step}",
    "write-refused": "Couldn't save your change to {thing}",
    "write-refused-role": "Couldn't save your change to {thing}:  your role can't write here",
    "write-refused-taken-down": "Couldn't save your change to {thing}:  Spell took it down",
    "write-refused-editor": "Couldn't save your change to {thing}:  it takes an editor of this space",
    "write-refused-manager": "Couldn't save your change to {thing}:  it takes a manager of this space",
    "write-refused-owner": "Couldn't save your change to {thing}:  it's someone else's, and only they change it",
    "write-refused-full": "Couldn't save your change to {thing}:  someone got the last place first",
    "write-refused-not-listed": "Couldn't save your change to {thing}:  only the people its list names sign up here",
    "write-refused-used-up": "Couldn't save your change to {thing}:  you've asked for every invitation you have",
    "language": "en",
    "duration-ago": "{time} ago",
    "duration-from-now": "in {time}",
    "write-retry": "Retry",
    "room-out-of-date": "This page is out of date.  What you've changed is kept:  reload to go on.",
    "room-reload": "Reload",
    "number-sent-as-other-text": (
        '{field} is a number, but its place sent "{value}", which reads as nothing;  '
        'if that\'s how it says it has none, say so:  `is a number or "{value}"`'
    ),
    "read-failed": "Can't read this right now:  {why}",
    "read-too-soon": "The server asks to wait:  try again in a little while",
    "read-too-soon-seconds": "The server asks to wait:  it'll be tried again in {seconds} seconds",
    "read-too-soon-minute": "The server asks to wait:  it'll be tried again in a minute",
    "read-too-soon-minutes": "The server asks to wait:  it'll be tried again in {minutes} minutes",
    "saved-added": "Add",
    "saved-removed": "Remove",
    "saved-changed": "Edit",
    "write-show-me": "Show me",
    "write-merged": "{thing}'s {field} also changed elsewhere.  Yours was kept;  theirs was:  {theirs}",
    "write-use-theirs": "Use theirs",
    "write-lost": "Someone else changed {thing}'s {field} at the same time, and theirs stands.  Yours was:  {mine}",
    "write-deleted": "Someone else deleted {thing} while you were changing it.",
    "stream-away": (
        "Lost touch with {place} for now.\nWhat you see may be out of date.\nIt catches up by itself once it's back."
    ),
    "write-use-mine": "Use mine",
    "write-restore": "Restore",
    "write-changed-under-draft": (
        "Someone else changed {thing} while you were editing it.  What you're editing doesn't show that yet."
    ),
    "guest-person": "Guest {number}",
    "sign-in-signed-out": (
        "You aren't signed in to {place}, so you can read it, and what you change waits here until you do."
    ),
    "sign-in-signing": "Signing in to {place}…",
    "sign-in-as": "Signed in to {place} as {name}, with an atmosphere account.",
    "sign-in-ended": (
        "Your sign-in to {place} has ended:  they last two weeks at most.  "
        "Sign in again, and what you changed goes through."
    ),
    "sign-in-failed": "That didn't sign you in:  {why}",
    "sign-in-abuse": "To report abuse on Spell:  {contact}",
    "sign-in-who": "Your handle, e.g. alice.bsky.social",
    "sign-in-as-spell": "Signed in to {place} with your Spell account, {name}.",
    "sign-in-menu-as": "Signed in as {name}",
    "sign-in-spell-signed-out": (
        "You aren't signed in to {place} with a Spell account:  "
        "until you are, it takes you to be this computer's person."
    ),
    "sign-in-cloud-signed-out": (
        "{place} is kept in this browser only, until you sign in with a Spell account:  "
        "then it's saved in the cloud, on every device you sign in on."
    ),
    "sign-in-check-email": (
        "Check your email:  {email} has a link and a code.  Open the link on any device, or type the code here."
    ),
    "sign-in-email": "Your email, e.g. ana@example.com",
    "sign-in-email-me": "Email me a link instead",
    "sign-in-password": "Your password",
    "sign-in-password-set": "Set a password",
    "sign-in-password-change": "Change password",
    "sign-in-password-current": "Your current password",
    "sign-in-password-new": "A new password, at least 8 characters",
    "sign-in-password-save": "Save password",
    "sign-in-password-cancel": "Cancel",
    "sign-in-password-saved": "Your password is saved.",
    "sign-in-code": "The six-digit code",
    "sign-in": "Sign in",
    "sign-out": "Sign out",
    "sign-in-bluesky": "Sign in with Bluesky",
    "sign-in-link-bluesky": "Link a Bluesky account",
    "sign-in-linked": "You can sign in with Bluesky too, as {handle}.",
    "sign-in-not-linked": (
        "That Bluesky account isn't linked to a Spell account here.  "
        "Spell is by invite only:  ask for an invite, sign in by email, then link it."
    ),
    "sign-in-taken-down": "The Spell account that Bluesky account is linked to was taken down by Spell.",
    "sign-in-linked-elsewhere": "That Bluesky account is linked to another Spell account already.",
    "page-previous": "Previous",
    "page-next": "Next",
    "page-number": "Page {page}",
    "page-number-of": "Page {page} of {pages}",
    "page-showing": "Showing {first}-{last} of {count}",
    "page-showing-more": "Showing {first}-{last} of {count}+",
    "page-size": "Rows per page",
    "site-no-such-page": "No such page",
    "site-page-waiting": "This page hasn't been made yet.",
    "site-create-page": "Would you like to create one?",
    "site-create-it": "Create it",
    "site-page-failed": "Sorry, this page couldn't be shown.",
    "site-page-failed-why": "{page} failed:  {why}",
    "table-edit": "Edit Table",
    "file-none": "Open a file to work on.",
    "file-open": "Open a file",
    "file-reopen": "Reopen {file} to save to it.",
    "file-reopen-button": "Reopen",
    "file-missing": (
        "Can't find {file}. It may have been moved, renamed or deleted. Your changes are safe on this device."
    ),
    "file-find": "Find it",
    "file-save-new": "Save as new file",
    "file-changed": "{file} changed. Read it again?",
    "file-read-again": "Read it again",
    "file-conflict-title": "{file} changed",
    "file-conflict": (
        "Someone changed {file} after you opened it. Which version do you want to keep?\n"
        "Keep theirs: open their version. Your changes are kept on this device, not lost.\n"
        "Keep yours: save your version over theirs.\n"
        "Keep both: save your version as a new file."
    ),
    "file-keep-theirs": "Keep theirs",
    "file-keep-yours": "Keep yours",
    "file-keep-both": "Keep both",
    "file-downloaded": (
        "{file} is in your Downloads folder. "
        "This browser can't save back to the file you opened, so each save downloads a new copy."
    ),
    "camera-missing": "There's no camera called \"{name}\" here.\nShowing the first camera instead.",
    "microphone-missing": "There's no microphone called \"{name}\" here.\nUsing the first microphone instead.",
}

# A named placeholder in a message, `{type}`.
_PLACEHOLDER = re.compile(r"\{(\w+)\}")


class MessageMethods:
    """`core.use_messages()` and `core.message()`."""

    # the running program's words for the core's messages, by key:  `None` for English
    _messages: dict[str, str] | None = None

    def use_messages(self, messages: dict[str, str] | None = None) -> None:
        """Speak the program's language:  `messages` from its words file, by key.  `None`:  back to English."""
        self._messages = messages

    def message(self, key: str, **values: object) -> str:
        """Message `key` in the program's language, each `{name}` in it filled with `values[name]`.

        - English when the program's words have no such key.
        - A placeholder with no value stays as written:  `{type}`.
        """
        template = (self._messages or {}).get(key) or MESSAGES[key]
        return _PLACEHOLDER.sub(lambda match: str(values.get(match[1], match[0])), template)
