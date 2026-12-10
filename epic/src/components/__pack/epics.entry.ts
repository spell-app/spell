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
  "epic-actions": "e42d9bddf2c0daf8",
  "epic-agents": "26ae609ae2a89b06",
  "epic-answer": "7b4ed5b3d29ca785",
  "epic-aside": "15367038443bf2af",
  "epic-ask": "0f74867ad8938218",
  "epic-away-line": "4deb56eabb44e54c",
  "epic-bells": "e4a208eccf6dc52d",
  "epic-cards": "b44c45db15214236",
  "epic-change": "7868f780114693b1",
  "epic-choice-rows": "dc605d277e75009a",
  "epic-choices": "8836095766bedad0",
  "epic-choices-bar": "11b8c93dd14ad9b3",
  "epic-clarify": "3bf79161a9ccb917",
  "epic-code": "9ede46451165e285",
  "epic-comment-pane": "92bedc547cbacd40",
  "epic-commit": "253fe237afbb4d31",
  "epic-event": "bc8c3d63dbe7bb74",
  "epic-feature-set": "338dc9bee41e38fa",
  "epic-focus": "3bf49489904b5800",
  "epic-item": "c431bcb216604916",
  "epic-kickoff": "1398f8fd772d5bac",
  "epic-link": "8ff9aa71357d80ee",
  "epic-list": "28c33df9652c4fdb",
  "epic-mark": "e41c8bc56d02aa3d",
  "epic-net-effect": "832f211f0fc33e84",
  "epic-new-item": "6265bfe629cd1ccc",
  "epic-note": "f6c8861575fe8dba",
  "epic-option-form": "c1d9546486938d2d",
  "epic-original": "b653734a188e7c98",
  "epic-overview": "8388fb364b893229",
  "epic-page": "88169293bff1d072",
  "epic-page-note-head": "f990c9c07fe08537",
  "epic-phase": "6b7112532f6ca32e",
  "epic-picture": "a1128e3ce4d94616",
  "epic-pills": "f16998f22e4d8f49",
  "epic-prompt": "fb61cb4cf17995dd",
  "epic-question": "b2fc781e8e2e192f",
  "epic-review": "120217a1fc4fed68",
  "epic-run": "e72888f89f6e8335",
  "epic-run-row": "2567c4b7d96f878d",
  "epic-section": "1162157a0f824cfe",
  "epic-send": "7dcaa731180b6f56",
  "epic-send-buttons": "930a5fab1e89a282",
  "epic-state-filter": "0b05ea261d0c2159",
  "epic-status": "6420c67910bd693f",
  "epic-step-output": "b9a4b8806409c8e4",
  "epic-summary": "7551c7f00996f76f",
  "epic-text-box": "f42681195cef5132",
  "epic-thread": "80fe1ec63793088c",
  "epic-update": "ed042d93f15ab67a"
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
