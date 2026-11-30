---
title: Wikipedia's edits, live, and back after the wifi drops
---

# Wikipedia's edits, live, and back after the wifi drops

Watch the Public Servers example hear Wikipedia's edits as they happen,
then turn the wifi off and on, and see it say so, and carry on.
About 5 minutes.

Start it with `spell runbook start streams`.

## Open Public Servers' Wikipedia tab

Open [Public Servers in the editor](http://localhost:3000/edit/@spell/examples/PublicServers?server=wikipedia) in Chrome,
and click **Run** in the top bar.
Click the **Wikipedia** tab, if it isn't picked already.

Should:  "Wikipedia, as it's edited", then a table that fills with English Wikipedia's edits,
a new row at the top every second or so:  each one's page, who made it, and what they said.

If not:  the page doesn't load:  the editor isn't running.  Run `spell server start` in the kit's folder, then try again.
The table stays empty for more than a minute:  open Chrome's console (**Option-Command-J**),
and tell Claude what it says, word for word.

## Turn the wifi off

Click the wifi icon in the menu bar, top right, and turn **Wi-Fi** off.
Wait 10 seconds.

Should:  a notice, once, in short lines:  "Lost touch with wikipedia for now.
What you see may be out of date.  It catches up by itself once it's back."
No new rows come while it's off, and the notice doesn't show again.

If not:  no notice:  tell Claude.  More than one notice for one break:  tell Claude how many.

## Turn the wifi back on

Turn **Wi-Fi** back on, from the same menu.
Wait up to 20 seconds.

Should:  new rows come again, by themselves, with no reload:
first the edits made while the wifi was off, then new ones as they happen.
No notice says it's back.

If not:  no new rows after a minute:  reload the page;  if rows come then, tell Claude it didn't come back by itself.
