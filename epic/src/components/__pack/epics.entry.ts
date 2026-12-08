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
  "epic-actions": "0ded736d85c36eaa",
  "epic-agents": "c6fccce7190cdf64",
  "epic-answer": "aa0bc11a4c5215bc",
  "epic-aside": "a9c3319d555d89ad",
  "epic-ask": "0cbf9653fcd7cebc",
  "epic-away-line": "b4fafee2d0431f30",
  "epic-bells": "7209924ef26a0b85",
  "epic-cards": "82a5149664aca2e2",
  "epic-change": "c61f9ab081655b4a",
  "epic-choice-rows": "7ff6d55e2ee8b028",
  "epic-choices": "3b71b58c88b104f9",
  "epic-choices-bar": "809733193e941290",
  "epic-clarify": "c654e01ea081f14a",
  "epic-code": "98f45c9585f2c291",
  "epic-comment-pane": "2aebd581f60008a1",
  "epic-commit": "21d681f4aab18715",
  "epic-event": "b3632243967d5db7",
  "epic-feature-set": "72c95d9cb0dfea96",
  "epic-focus": "b506e8a0da0e50ce",
  "epic-item": "809faf3f5c081f47",
  "epic-kickoff": "02ee0496784df2ea",
  "epic-link": "ccd1d9aaae3b19d8",
  "epic-list": "5aabb20824e0c166",
  "epic-mark": "976cfc4789852b3a",
  "epic-net-effect": "88ca9cec3ab4a08b",
  "epic-new-item": "af9bf48a5394f197",
  "epic-note": "05ee534c290c8bb9",
  "epic-option-form": "5659811c686b454c",
  "epic-original": "a6fad4923f17e53c",
  "epic-overview": "fda52e4f8c0aaca5",
  "epic-page": "2e874789f126c597",
  "epic-page-note-head": "473d53d73b112ef1",
  "epic-phase": "4ab72a2a3c8426a7",
  "epic-picture": "feb5fc4b835ec1a3",
  "epic-pills": "166064a1f3d24afa",
  "epic-prompt": "512ecaf069d78d39",
  "epic-question": "36721d5055d2f394",
  "epic-review": "b680fba80f5982de",
  "epic-run": "5c39d7b7d0318d2d",
  "epic-run-row": "9f8d9d8e817c3376",
  "epic-section": "ffa6ef879ae5b7a3",
  "epic-send": "dca59e49112a09e1",
  "epic-send-buttons": "8638c861d48e8381",
  "epic-state-filter": "ff55a3ce0fbf517c",
  "epic-status": "8ac6c23869533292",
  "epic-step-output": "11c611cd03da9945",
  "epic-summary": "63828d4e0c87090d",
  "epic-text-box": "4f90a38f750e6809",
  "epic-thread": "3ac1e4a944bf5719",
  "epic-update": "2768032bc6348970"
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
