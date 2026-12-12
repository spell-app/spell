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
  "epic-actions": "10b8676c5125ee1f",
  "epic-agents": "04c8e0d542266051",
  "epic-answer": "57d1da18a95ba982",
  "epic-aside": "2322afe3a7b7d9a3",
  "epic-ask": "db596e5e798eed3d",
  "epic-away-line": "0a163283ab418bb4",
  "epic-bells": "fb6e7fb6bf6dc25e",
  "epic-cards": "a7c9bd9f7f2932af",
  "epic-change": "9d48e2cbaf2930eb",
  "epic-choice-rows": "3d7716fe7f347ef3",
  "epic-choices": "4f346e53975ac26c",
  "epic-choices-bar": "080380e88a727ac1",
  "epic-clarify": "697b990b38821a7e",
  "epic-code": "b1c14f9cb9efbfb5",
  "epic-comment-pane": "ff83ab04fa712d95",
  "epic-commit": "80f56d8803e4da44",
  "epic-event": "bd2d578b9ea5182c",
  "epic-feature-set": "e8596691513fc2fe",
  "epic-focus": "79c32ad88be64ff4",
  "epic-item": "5061ec298565f016",
  "epic-kickoff": "b76a38c891b18c78",
  "epic-link": "6d0b3d2abf74c5f5",
  "epic-list": "c7ff04d37bf7958f",
  "epic-mark": "ba78ae8ebf232ff2",
  "epic-net-effect": "d4229ef30b5243fd",
  "epic-new-item": "abe8e03189981be7",
  "epic-note": "6a5aeef7ca9fa37e",
  "epic-option-form": "228ee6503fe2018d",
  "epic-original": "23c03043322612a1",
  "epic-overview": "2275e1d81c4878a6",
  "epic-page": "0fc79c0d62639323",
  "epic-page-note-head": "9ab75c23c0099570",
  "epic-phase": "1eaae45aa00acb06",
  "epic-picture": "88af3b925293f7fa",
  "epic-pills": "d731e315268c5dc1",
  "epic-prompt": "bdda746eb4f0752b",
  "epic-question": "1f8861b041ca7ab1",
  "epic-review": "b160d1a8133821d2",
  "epic-run": "8945e52a886c5aeb",
  "epic-run-row": "86ad412fecb58368",
  "epic-section": "f480bbc6051dc38d",
  "epic-send": "ad7c7e0b9ccb3d77",
  "epic-send-buttons": "1e6b215aeade75a8",
  "epic-state-filter": "e134544af33c3a3a",
  "epic-status": "456f94fee9df9beb",
  "epic-step-output": "32ae1dc4a09bec6a",
  "epic-summary": "79166af5a307affd",
  "epic-text-box": "5c7a66366d9010cb",
  "epic-thread": "5b946165d41274a0",
  "epic-update": "1e975527987c371f"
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
