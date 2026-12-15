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
  "epic-actions": "734c8337dfef055e",
  "epic-agents": "97301dbbbb4ac784",
  "epic-answer": "3b85d11247018bac",
  "epic-aside": "527dda83abbb25e0",
  "epic-ask": "7142de863baff320",
  "epic-away-line": "547ae758360170ad",
  "epic-bells": "4009645830296c59",
  "epic-cards": "a757e92726fbf18a",
  "epic-change": "87caecf1561a5632",
  "epic-choice-rows": "6b5f613e05c883f7",
  "epic-choices": "4c7a0e4a02e03ea6",
  "epic-choices-bar": "9eea40bae97f3cb5",
  "epic-clarify": "f1363cfebe0edc1f",
  "epic-code": "b3373838668006bd",
  "epic-comment-pane": "0a85dbaea96e34f9",
  "epic-commit": "2f81ec969d64be38",
  "epic-event": "8b1297eace3140c4",
  "epic-feature-set": "3306e42f905371f9",
  "epic-focus": "e8ee3b9e295756b0",
  "epic-item": "507bb295d2896309",
  "epic-kickoff": "ac85786ef89349ff",
  "epic-link": "d949765f6e5d2f39",
  "epic-list": "0cd481a84662a761",
  "epic-mark": "f0f7101a36b84be2",
  "epic-net-effect": "41ac3ba101f391cd",
  "epic-new-item": "c35f30109a65426d",
  "epic-note": "b5ad3317954cb2e9",
  "epic-option-form": "bb0f3fc62d83255f",
  "epic-original": "e59dbde5a47fd99e",
  "epic-overview": "f60ade4920cc06fd",
  "epic-page": "38f64e08061a3b46",
  "epic-page-note-head": "372a431533300bf4",
  "epic-phase": "203c810c4b370186",
  "epic-picture": "2351d69fe70c09bd",
  "epic-pills": "1cc29762b3492a10",
  "epic-prompt": "e57fffedc09cfa60",
  "epic-question": "ab34b83e5984b9c8",
  "epic-review": "0f6ad77a435528bf",
  "epic-run": "e6026a2a67904a58",
  "epic-run-row": "dcc1ede2b33f4955",
  "epic-section": "d8e60d4c1fb4d93d",
  "epic-send": "05cfb98d47572d03",
  "epic-send-buttons": "734cee4960f78293",
  "epic-state-filter": "e0115f6674d59a74",
  "epic-status": "6f99cf3a7c2efe61",
  "epic-step-output": "93eba558ecf42498",
  "epic-summary": "3d06e111d0d74a52",
  "epic-text-box": "0631320bc44dbe42",
  "epic-thread": "2f35ce86401931d7",
  "epic-update": "ad6123ca80f4e9d2"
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
