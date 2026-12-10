/* GENERATED -- do not edit:  `spell pack build epics` */
/**
 * The `epics` pack's script:  registers with the page's Spell UI, which adds the catalog, and loads its
 * families (`epics/<family>.js`, ES modules beside the script) on first use, or all at once (`define()`).
 * - `families`:  each family's sources' hash, so a page swapping in a rebuilt pack re-renders only what changed;
 *   and its module's query, so a rebuilt family is a new module, an unchanged one the same
 */
import { CATALOG } from "./epics.catalog"

/** The page's Spell UI (the docs bundle's, the site's):  `loading` until the docs bundle has run (`spell-ui.js`). */
const { SpellUI } = globalThis as unknown as {
  SpellUI?: { registerPack?(pack: object): void; loading?: Promise<unknown> }
}

/** This script's own address:  its families are beside it.  Read as it runs, while `currentScript` is set. */
const BASE = document.currentScript instanceof HTMLScriptElement ? document.currentScript.src : location.href

/** Each family folder => its sources' hash. */
const FAMILIES: Record<string, string> = {
  "epic-actions": "28b6739d7a59fd3e",
  "epic-agents": "79ad020784248e45",
  "epic-answer": "25fa720820c6f238",
  "epic-aside": "4837f03d703e91c7",
  "epic-ask": "b34aaca4d0c426f9",
  "epic-away-line": "3d24f67f59671ac8",
  "epic-bells": "c297260eafe1b043",
  "epic-cards": "336248b8ea6976f2",
  "epic-change": "2ecb4b5ed504b7a4",
  "epic-choice-rows": "faa795f90f2bfede",
  "epic-choices": "53f7c0f3f255f8de",
  "epic-choices-bar": "8671d0ddd01013f4",
  "epic-clarify": "3ed39618175ec7ee",
  "epic-code": "f883389fef072c72",
  "epic-comment-pane": "b6bd28481c6266e6",
  "epic-commit": "5697cebff742840d",
  "epic-event": "d2ed1a1e1cccf884",
  "epic-feature-set": "e4714a3f6534dcd1",
  "epic-focus": "b18abf03c5387795",
  "epic-item": "4c1dd6676ccdd4fc",
  "epic-kickoff": "fece6f7e356360fb",
  "epic-link": "b4f06e756e2cfeb1",
  "epic-list": "5bb83085a3e297c5",
  "epic-mark": "50f94647d2d69ea3",
  "epic-net-effect": "97662aeb312391b5",
  "epic-new-item": "6465405faf6fc2aa",
  "epic-note": "65f9303d3de5e1c6",
  "epic-option-form": "4356d6776ff12e5a",
  "epic-original": "eaed8daeeb9d820d",
  "epic-overview": "2f6d5ee507b20368",
  "epic-page": "93e215f0b7d9cd19",
  "epic-page-note-head": "6d3f885dda6e61cb",
  "epic-phase": "87ec7902ba90129f",
  "epic-picture": "cbab7ac5b3680f7d",
  "epic-pills": "bb9c4d4219325f50",
  "epic-prompt": "5eb36dd469817ffa",
  "epic-question": "adf8264384e7b8eb",
  "epic-review": "1d436aef33bd6dd8",
  "epic-run": "8f31bb136489a408",
  "epic-run-row": "60e83dacc3730c4e",
  "epic-section": "e9eb0c4251102804",
  "epic-send": "ce71dd25fe53ea1f",
  "epic-send-buttons": "7e4bb65c708e1480",
  "epic-state-filter": "bfd686bb6dca088e",
  "epic-status": "a68e14f5b0200a38",
  "epic-step-output": "9e977753b5dbc2b2",
  "epic-summary": "338a79e3c9e098a0",
  "epic-text-box": "894e71392524cd42",
  "epic-thread": "9f5cd5f08a532e56",
  "epic-update": "9d44d3be369335db"
}

/**
 * Each family's versions this page imported, in order, by `<pack>/<family>`:  page-wide, so a rebuilt copy of this
 * script (a swap) sees what the last one imported.
 */
const IMPORTED = ((globalThis as unknown as { __spellPackFamilies?: Record<string, string[]> }).__spellPackFamilies ??=
  {})

/**
 * Import family `folder`'s module, which defines its tags.
 * - Its query is its sources' hash, so an unchanged family is the module the page has;  a version the page had
 *   BEFORE the last (an edit undone) gets a query of its own, or the browser would hand back that module, whose
 *   `define()` ran long ago, and the page keep the newer one.
 */
function loadFamily(folder: string): Promise<unknown> {
  const hash = FAMILIES[folder] ?? ""
  const seen = (IMPORTED[`epics/${folder}`] ??= [])
  if (seen[seen.length - 1] !== hash) seen.push(hash)
  const again = seen.indexOf(hash) < seen.length - 1 ? `-${seen.length}` : ""
  const url = new URL(`./epics/${folder}.js?v=${hash}${again}`, BASE)
  return import(/* @vite-ignore */ url.href)
}

function register() {
  SpellUI!.registerPack!({
    name: "epics",
    prefix: "epic-",
    catalog: CATALOG,
    families: FAMILIES,
    loadFamily,
    define: () => Promise.all(Object.keys(FAMILIES).map(loadFamily)).then(() => undefined)
  })
}

if (SpellUI?.registerPack) register()
else void SpellUI?.loading?.then(register)
