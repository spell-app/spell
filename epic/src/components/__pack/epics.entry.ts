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
  "epic-actions": "c5ea4bf8577286a7",
  "epic-agents": "ca439371be22c08e",
  "epic-answer": "afed546a32cf4349",
  "epic-aside": "44250ed763ef7c02",
  "epic-ask": "0e03bdbe5d4e11e5",
  "epic-away-line": "f81c843efe774155",
  "epic-bells": "de6b4e4c58a3800e",
  "epic-cards": "1e7ad950e20baf22",
  "epic-change": "0b0a1004f0d09ff7",
  "epic-choice-rows": "92ce963628d91c3f",
  "epic-choices": "c44fbffcc303f9b7",
  "epic-choices-bar": "cbcdd2bdbc869757",
  "epic-clarify": "692b8200f60c2050",
  "epic-code": "c63a5fc3fd190fd2",
  "epic-comment-pane": "35e3f6306d0151dd",
  "epic-commit": "59ac1d4be2ee52e3",
  "epic-event": "be2b199e2485ae17",
  "epic-feature-set": "b57e9fcf6e52b9f2",
  "epic-focus": "fadc8f25056bc8de",
  "epic-item": "936600196f0e0368",
  "epic-kickoff": "b0c60c76873d5a2f",
  "epic-link": "1dacd333d2a5fb39",
  "epic-list": "e414c9d1d9d2341f",
  "epic-mark": "46a421692511d7a6",
  "epic-net-effect": "a58d810f412eeb47",
  "epic-new-item": "5296cb3999e481b1",
  "epic-note": "976863369657ff1d",
  "epic-option-form": "bf597225321d0cd5",
  "epic-original": "dfcb335c5e736e90",
  "epic-overview": "8e4b81ca0e6f2d56",
  "epic-page": "96628c04e4df1b6f",
  "epic-page-note-head": "fbc20e5bde7f5677",
  "epic-phase": "9406b51f54d0c617",
  "epic-picture": "06cbd7a32d54e4d6",
  "epic-pills": "042ff679da80fdb6",
  "epic-prompt": "0866f9e463827b53",
  "epic-question": "f0af811daf71d504",
  "epic-review": "db820d907f1dbabb",
  "epic-run": "a403d00552595f6f",
  "epic-run-row": "443646eb2ffd6202",
  "epic-section": "8e2c620a33afd242",
  "epic-send": "d9db96a7398fde98",
  "epic-send-buttons": "9a9eec52f4877e32",
  "epic-state-filter": "e3f23ff283b14bca",
  "epic-status": "ee90194842418880",
  "epic-step-output": "b5c1ca7b6a7fe709",
  "epic-summary": "1ce8a857b3e4de98",
  "epic-text-box": "2b6b7aa3b7e57950",
  "epic-thread": "b851a93967cda30b",
  "epic-update": "d7aca8bf496280da"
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
