---
title: The editor's code, with VoiceOver
---

# The editor's code, with VoiceOver

Listen to the editor's code pane with VoiceOver, the Mac's screen reader:
the pane should be named "Code", read each line as you move through it, and show a ring when Tab brings you in.
About 5 minutes.

Start it with `spell runbook start voiceover-code`.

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

## Tab into the code

Click the tab **Card.spell** above the code, then press **Tab** until the code itself has the focus.

Should:  a blue ring round the code pane, and VoiceOver says "Code, edit text" (or "Code, text area").

If not:  tell Claude what VoiceOver said, and whether a ring showed.

## Read the lines

Press **Down Arrow** three times, then **Up Arrow** once.

Should:  VoiceOver reads each line the cursor lands on, its words as they're written, e.g. "its rank is one of ace,
2 ... 10, jack, queen, king".

If not:  tell Claude what it read instead:  nothing, the whole file, or something else.

## A click, no ring

Click in the middle of the code with the mouse.

Should:  the blue ring goes;  the cursor is where you clicked.

If not:  tell Claude whether the ring stayed.

## Turn VoiceOver off

Press **Command-F5** again.

Should:  VoiceOver says "VoiceOver off".
