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
  "epic-actions": "dab2ec33531934f7",
  "epic-agents": "b72d811655fd553a",
  "epic-answer": "0cf07b5259926a2d",
  "epic-aside": "3696b0b1b6cc4189",
  "epic-ask": "591db2d7a44dd08e",
  "epic-away-line": "e3ce05560f32fa4c",
  "epic-bells": "f088cb3a91873c3f",
  "epic-cards": "55fe2787c393adaf",
  "epic-change": "c5c7fa533646dba6",
  "epic-choice-rows": "8a8ee7eaf4d8e6ef",
  "epic-choices": "91fa30dfc5bfd0f8",
  "epic-choices-bar": "29259a2cefbd246e",
  "epic-clarify": "c46349c6ba162a5a",
  "epic-code": "09c6f1b56e9953d8",
  "epic-comment-pane": "e4dfb9f48682f390",
  "epic-commit": "724ff0d2c7d9f973",
  "epic-event": "6fee8c02e33d1b48",
  "epic-feature-set": "aa950a7c4d8d0788",
  "epic-focus": "af48f8b44503b3de",
  "epic-item": "b4fa1faaaa9fe865",
  "epic-kickoff": "4ebfbdd9b11fb8fd",
  "epic-link": "8e255cf96c19a018",
  "epic-list": "da9fff62471f34ee",
  "epic-mark": "6b6b42ce9a13efc2",
  "epic-net-effect": "d86dc3e7c965446c",
  "epic-new-item": "5a7c22dfd0637449",
  "epic-note": "302993299374f9a8",
  "epic-option-form": "ea022c0265790134",
  "epic-original": "848096e6c65c76f3",
  "epic-overview": "b965f179441e919b",
  "epic-page": "b338f34c28dd9d65",
  "epic-page-note-head": "732de15b2cec4903",
  "epic-phase": "cd101f58d80ec9b4",
  "epic-picture": "80ddb5fe1759d831",
  "epic-pills": "e67ddca6fcd43d1c",
  "epic-prompt": "2c7409f88725c8fb",
  "epic-question": "0ff7beb1c7f426e8",
  "epic-review": "792b1e93a57e68a4",
  "epic-run": "beac24793f39b6c1",
  "epic-run-row": "5740bc96f97baed1",
  "epic-section": "0ac2b7268c81caff",
  "epic-send": "3b6ea724e915235f",
  "epic-send-buttons": "ef92e93d90865c43",
  "epic-state-filter": "848d6de5e302524b",
  "epic-status": "e50557bb2af7c66d",
  "epic-step-output": "7a3e06c96a179362",
  "epic-summary": "1e5bca07b6b8ec08",
  "epic-text-box": "4f86ab12daac42dc",
  "epic-thread": "41f1b840b7368221",
  "epic-update": "b4ea47d76bd42f70"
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
