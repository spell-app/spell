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
  "epic-actions": "2139f12295c4b0b7",
  "epic-agents": "d353e45a9a082d0d",
  "epic-answer": "62d3bf38a59684b2",
  "epic-aside": "a8e414a1a37c9077",
  "epic-ask": "0599b0afd5baad09",
  "epic-away-line": "951d934ad3d45189",
  "epic-bells": "0fbefecfa91bcde2",
  "epic-cards": "cb7554bf29bdf48c",
  "epic-change": "ceb479eba4db9dcc",
  "epic-choice-rows": "93d299d89b8dabec",
  "epic-choices": "612ced695fe87f30",
  "epic-choices-bar": "1fecd6941db7408c",
  "epic-clarify": "06a2cf49b91f36c9",
  "epic-code": "3d4f39db99d9f266",
  "epic-comment-pane": "e8f11f56b9292e1c",
  "epic-commit": "fcee2d241b15b19d",
  "epic-event": "e0bb7430c319bc07",
  "epic-feature-set": "ac823482a65c4973",
  "epic-focus": "2a62bf165503bce9",
  "epic-item": "f40bc05193af4689",
  "epic-kickoff": "39ffc36330927d81",
  "epic-link": "b3b2c238ac0e7f68",
  "epic-list": "24c4e22c17d2cbc2",
  "epic-mark": "2c88b7916978eb8d",
  "epic-net-effect": "775c4558d04547aa",
  "epic-new-item": "8a88b47189dd9a03",
  "epic-note": "77283e1587695274",
  "epic-option-form": "2fa1a4d619501c5c",
  "epic-original": "64222fab75b8f490",
  "epic-overview": "a1c0dbfe6ae6ae16",
  "epic-page": "4605c8ee9b8b2321",
  "epic-page-note-head": "7d68e47fdbde0774",
  "epic-phase": "b0a76fcd03fc8bae",
  "epic-picture": "ce9071a2d3a40f3a",
  "epic-pills": "00ad276554934072",
  "epic-prompt": "66a755c9e357d8a0",
  "epic-question": "0341d83a65a97c85",
  "epic-review": "daf779d3cee82679",
  "epic-run": "ecb3144d5ea9d0bf",
  "epic-run-row": "a0704e76f3ef5a03",
  "epic-section": "90b9cf8b4d9c46e0",
  "epic-send": "9a63493ad193da73",
  "epic-send-buttons": "856da79890007a77",
  "epic-state-filter": "12c181be5c29d00a",
  "epic-status": "b4c10b3d00225e3e",
  "epic-step-output": "0c482115621df392",
  "epic-summary": "a34b2f1bffe6c5f2",
  "epic-text-box": "f2926d3de19dc57a",
  "epic-thread": "324480d1b58a39bb",
  "epic-update": "80664c69985fed3f"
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
