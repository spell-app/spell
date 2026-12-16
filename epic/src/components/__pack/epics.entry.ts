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
  "epic-actions": "879e51a359e9c18a",
  "epic-agents": "5aa37a263be7447f",
  "epic-answer": "e7b2eecfd1ceb28c",
  "epic-aside": "27b93d7872399a8d",
  "epic-ask": "9fab92ff98e01782",
  "epic-away-line": "33d268b7af488cf7",
  "epic-bells": "673941222b28f493",
  "epic-cards": "e4a56b0aacb6d76f",
  "epic-change": "ef5df0516d31505b",
  "epic-choice-rows": "5a064024678d253a",
  "epic-choices": "3b2e8dfc282f7bbb",
  "epic-choices-bar": "78565909e2cd2525",
  "epic-clarify": "6a90a373e9a5f5fa",
  "epic-code": "b5a73f7290ded96c",
  "epic-comment-pane": "cf7d721c6293dd55",
  "epic-commit": "bbd76b1218113ef0",
  "epic-event": "0b3db21b4a9ce1ff",
  "epic-feature-set": "4e65742d45636509",
  "epic-focus": "e1150117635a6f45",
  "epic-item": "89c8fcd174d494a3",
  "epic-kickoff": "cf436541f2d08265",
  "epic-link": "b33e2475cfc3481e",
  "epic-list": "6c396fadb29bba8d",
  "epic-mark": "10b9729cdf2adb78",
  "epic-net-effect": "55f336f32fd279b7",
  "epic-new-item": "3f409b9899248cf3",
  "epic-note": "fe79c6f5b3df6e3f",
  "epic-option-form": "dacbfa147e285609",
  "epic-original": "392adc8d1f51c1f9",
  "epic-overview": "9e5982211069c3fa",
  "epic-page": "45947ceff96b35b3",
  "epic-page-note-head": "65a88df040833957",
  "epic-phase": "763b4560c0a048aa",
  "epic-picture": "a2eee4630258ee48",
  "epic-pills": "4eb8d3cec5268047",
  "epic-prompt": "b19bdbc2b02ff725",
  "epic-question": "a04f6dc35ac1d073",
  "epic-review": "ca3cb8d18d6ecdab",
  "epic-run": "e6643ae86a5feac5",
  "epic-run-row": "49e99307b933c782",
  "epic-section": "8f24f990e26831ad",
  "epic-send": "d40b405f88ea8a61",
  "epic-send-buttons": "488c6837ddf0dda9",
  "epic-state-filter": "a7aecedfe73d9bdc",
  "epic-status": "fa25791915dc0eed",
  "epic-step-output": "af731d63d13daa3b",
  "epic-summary": "0898986f1964bc16",
  "epic-text-box": "57a0a13681777944",
  "epic-thread": "9eef02ab3d268d9d",
  "epic-update": "27cd4991bf7265a7"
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
