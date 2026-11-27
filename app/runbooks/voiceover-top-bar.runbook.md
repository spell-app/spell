---
title: The editor's top bar, with VoiceOver
---

# The editor's top bar, with VoiceOver

Listen to the editor's top bar with VoiceOver, the Mac's screen reader:
the modes (Run, Edit, Design) should read as tabs, and the icons beside them as buttons, each on or off.
About 5 minutes.

Start it with `spell runbook start voiceover-top-bar`.

## Open Solitaire in the editor

Open [Solitaire in the editor](http://localhost:3000/edit/@spell/examples/Solitaire) in Safari,
VoiceOver's best browser.
Wait until the cards and the code show.

Should:  the editor, in Edit, the cards on the left, the code on the right.

If not:  the page doesn't load:  the editor isn't running.  Run `spell server start` in the kit's folder, then try again.

## Turn VoiceOver on

Press **Command-F5**.
VoiceOver says "VoiceOver on, Safari".

Should:  a dark box at the bottom of the screen shows what VoiceOver says.

If not:  nothing:  on a laptop, press **Fn-Command-F5**, or turn it on in System Settings, Accessibility, VoiceOver.

## The modes, as tabs

Click **Edit** in the top bar, then press **Control-Option-Left Arrow** and **Control-Option-Right Arrow** to move
between Run, Edit and Design.

Should:  each one is read as a tab, e.g. "Edit, selected, tab, 2 of 3", and the group is named
"Run, edit or debug, tab group".

If not:  tell Claude what VoiceOver said instead, word for word.

## The icons, as buttons on or off

Press **Control-Option-Right Arrow** past Design, through the four round icons:
Inspect app, Code, Compiled JavaScript, Anatomy.

Should:  each is read as a toggle button, on or off:  "Code, selected, toggle button" for the code, which is open;
"Inspect app, toggle button" for the others, which are off.  The group is named "Editing tools".

If not:  tell Claude what VoiceOver said for each icon, word for word.

## Turn one on

On **Compiled JavaScript**, press **Control-Option-Space** to click it, then listen again.

Should:  the compiled code opens beside the code, and the button now says "selected".
Press **Control-Option-Space** again to close it.

If not:  tell Claude whether it opened, and what VoiceOver said.

## Turn VoiceOver off

Press **Command-F5** again.

Should:  VoiceOver says "VoiceOver off".
