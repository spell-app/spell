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
  "epic-actions": "cc88273f65f95526",
  "epic-agents": "adbb26e8b716dee2",
  "epic-answer": "6b2b8a11e80fa866",
  "epic-aside": "3c8df27e513bb541",
  "epic-ask": "f347076d34cdfd89",
  "epic-away-line": "9fcb5e732f791170",
  "epic-bells": "da9907f73595320e",
  "epic-cards": "8b210cf423d41f69",
  "epic-change": "ca2949998fe78690",
  "epic-choice-rows": "b8bdead781c6cbad",
  "epic-choices": "b1421a61173bf6c5",
  "epic-choices-bar": "4cc0eb822d9c0e6e",
  "epic-clarify": "0cf206aeeb7a54ab",
  "epic-code": "784779f54bb1e4da",
  "epic-comment-pane": "6a8188e22b831883",
  "epic-commit": "963ca2f2617da74f",
  "epic-event": "fd936937ff02e287",
  "epic-feature-set": "384650f80e7b2b83",
  "epic-focus": "9010e72b23fa8bde",
  "epic-item": "b17d4c9eb81a0633",
  "epic-kickoff": "ad3b6112f993bc2e",
  "epic-link": "83926014aa2db09a",
  "epic-list": "5e6e35313e39fe11",
  "epic-mark": "d864444cfb76e4b6",
  "epic-net-effect": "39ebf80e5ccd716e",
  "epic-new-item": "117adfaaa628d7aa",
  "epic-note": "145ecdb78c0c7601",
  "epic-option-form": "ba4ae6688e79dd8d",
  "epic-original": "f51a80d4cfb7296d",
  "epic-overview": "a1ef13545b2e05bd",
  "epic-page": "eda9af6e21a2b7af",
  "epic-page-note-head": "6106ea45d085749b",
  "epic-phase": "273475ba16850043",
  "epic-picture": "71d6ff74b34e7b56",
  "epic-pills": "dfff0a96dc6bc772",
  "epic-prompt": "f85e90aaad2f2486",
  "epic-question": "38dd6c55f3e11768",
  "epic-review": "6ef35b5f304ae18f",
  "epic-run": "b275f63ef5f0e8d4",
  "epic-run-row": "b4109dfa93ce7688",
  "epic-section": "5ee8f1b3131a50dd",
  "epic-send": "aeab38c9ce4a15b5",
  "epic-send-buttons": "e1614892722e241f",
  "epic-state-filter": "2bc8b15f46576d0d",
  "epic-status": "2e071e217fbebc7d",
  "epic-step-output": "2315637e12d829d7",
  "epic-summary": "9d8a64725dc9dd74",
  "epic-text-box": "729bf76721562b36",
  "epic-thread": "e2955143349c5cd3",
  "epic-update": "9284e5ace630a0b1"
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
