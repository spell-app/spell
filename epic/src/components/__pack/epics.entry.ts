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
  "epic-actions": "735dc6660d081624",
  "epic-agents": "e2debe1e315381ea",
  "epic-answer": "6d3a539f7eff64e3",
  "epic-aside": "69a7409393a87438",
  "epic-ask": "5fbe5b6386cff978",
  "epic-away-line": "199d74473c44c603",
  "epic-bells": "71525ae26a96232f",
  "epic-cards": "4bd23384bda976b4",
  "epic-change": "a75d1f7c6f1926a0",
  "epic-choice-rows": "9ba712914e0be1e2",
  "epic-choices": "e7df943227dc5e8a",
  "epic-choices-bar": "a8d9d724ad91f3d0",
  "epic-clarify": "372b1c8a8ea327da",
  "epic-code": "64c6b2d20d73aac5",
  "epic-comment-pane": "ec0f7cc4734bc714",
  "epic-commit": "137836454e346860",
  "epic-event": "d3d8af39e2c179e1",
  "epic-feature-set": "4b061559f8eb31ff",
  "epic-focus": "b3e182211304dea9",
  "epic-item": "eca79c708301a63f",
  "epic-kickoff": "2f77f9e128802620",
  "epic-link": "a6d2f6077dbee0d7",
  "epic-list": "d511390acc4946f2",
  "epic-mark": "5f882f82fc017e38",
  "epic-net-effect": "3ff8761d0bd8b06f",
  "epic-new-item": "3bb4135bba116636",
  "epic-note": "2836ebc6611f18b9",
  "epic-option-form": "1e5646bb2d5815df",
  "epic-original": "63b792f5329874a6",
  "epic-overview": "140662353dc8440f",
  "epic-page": "ef315adf5eff3ae2",
  "epic-page-note-head": "3e539d17bacb6a06",
  "epic-phase": "bc5e4fd60ea47185",
  "epic-picture": "09e6e2f96d20e110",
  "epic-pills": "09e91fb36d5fe6dd",
  "epic-prompt": "9946d03ecd956fb3",
  "epic-question": "6d9c99362768e68d",
  "epic-review": "3e9fe8945e10408b",
  "epic-run": "9e0f3142a366a995",
  "epic-run-row": "f41ecb77acb165c4",
  "epic-section": "e5a93d78fe4f28bc",
  "epic-send": "24955639162882e9",
  "epic-send-buttons": "e0a0844f4e55d42b",
  "epic-state-filter": "db137cd1fcfa42c8",
  "epic-status": "c68f29fd93bf35b7",
  "epic-step-output": "07b6d409993211e3",
  "epic-summary": "8dfb15658142ad24",
  "epic-text-box": "f2b2b806f6f3146b",
  "epic-thread": "deab7cd2f0289e69",
  "epic-update": "2e837234e16f5675"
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
