---
name: archify
description: Draw a picture for a Spell guide with Archify, in its own look -- an architecture, workflow, sequence, data-flow, lifecycle, ERD, class, tree, timeline or waterfall diagram, saved beside the guide as its source and light and dark SVGs (no interactive page).  Use ONLY when the person asks for a guide's picture to be drawn ("draw the nine steps picture", "fill that picture to come"), or names `/archify`.  Never for an answer, a comparison or a report:  no explainer pages.
---

# /archify

Draws a guide's picture with Archify, in its own look (epic `docs` Q6, Owen, 2026-11-27:  "archify in its own look
for now").
- A README's picture stays Mermaid, which GitHub draws (`yarn mermaid:pretty`).
- Archify is an outside, open-source skill (Apache-2.0, github.com/tt-a1i/archify).
  It is NOT in this repo:  it's 24 MB with its modules.
  It lives at `~/.spell/tools/archify`, version 3.3.2.

## Its settings, every run

- `[archify explainer: on-demand]`:  make NO explainer page, ever, from this skill.
  Archify's own default makes one unasked for comparisons, reports and plans.
- `ARCHIFY_UPDATE_CHECK_DISABLED=1` on every command:  its only network call is that check.
- `ARCHIFY_CHROME`:  Playwright's Chrome for Testing (`npx playwright` installed it), never the person's own Chrome.

## Steps

1. Missing `~/.spell/tools/archify`:  stop, and say so in one line.
   Installing it again is a choice for the person:  it runs someone else's code.
   - Read its `SKILL.md` and every script that starts a process or reaches the network before running any of it.
2. Read Archify's own steps:  `~/.spell/tools/archify/SKILL.md`, its "Native diagram authoring", and the reference it
   names for the diagram's kind.
3. The facts come from the guide's own text and the pages it links:  never invent a box or an arrow.
4. Write the source beside the guide, in its `pictures/` folder:  `<name>.<kind>.json`.
5. `node ~/.spell/tools/archify/bin/archify.mjs finalize <kind> <name>.<kind>.json <name>.html --browser-check`,
   then `bin/export-svg.mjs <name>.html <name>.light.svg light` and the same for `dark`.
   - Then DELETE `<name>.html`:  a guide keeps no interactive page (epic `docs` Q7, Owen, 2026-11-27:
     "the interactive versions are crap, don't need to keep them").
   - Archify draws the SVGs from that page, so finalize still writes it;  the source draws it again.
6. Put it in the guide in place of its dashed "picture to come" card, as the overview guide does:
   `<figure class="spell-picture">`, its light SVG in an `<img>` that links nothing, the card's title as its
   `<figcaption>` (the guide template's "A picture to come").
7. Delete the receipts Archify leaves beside the files:
   only `<name>.<kind>.json`, `<name>.light.svg` and `<name>.dark.svg` stay.
