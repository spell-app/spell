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
  "epic-actions": "39d44d6d4e9c1a77",
  "epic-agents": "5a866810ce4ae906",
  "epic-answer": "c6d28ca7faa30b46",
  "epic-aside": "a08eaee2fef30d90",
  "epic-ask": "1aeb4b0466e74e40",
  "epic-away-line": "d3d5c530b2d11a59",
  "epic-bells": "e71505f645d515a6",
  "epic-cards": "4ca06ab39fa7c687",
  "epic-change": "2d1adc4abba16aaa",
  "epic-choice-rows": "9626816140783ffd",
  "epic-choices": "16a7f0d303bbfbce",
  "epic-choices-bar": "a2ea0be1afc54dfc",
  "epic-clarify": "e108e31d8f213ef3",
  "epic-code": "442a315dc9b2c15f",
  "epic-comment-pane": "45ee29b3cd6593f0",
  "epic-commit": "c7efe6c8ba4be0fa",
  "epic-event": "4b47884315916264",
  "epic-feature-set": "4543b8a393777cf8",
  "epic-focus": "05cf184b9d0253b2",
  "epic-item": "300e7748b8244019",
  "epic-kickoff": "a75b574999bd0420",
  "epic-link": "7bc030a66f827b2c",
  "epic-list": "949483e767119394",
  "epic-mark": "2583c13d1c85c71a",
  "epic-net-effect": "37ddb02dafad7d3a",
  "epic-new-item": "2562ee4ce6fd3786",
  "epic-note": "6d40097e88455af5",
  "epic-option-form": "e90ecb48fd30b356",
  "epic-original": "0baf86ab1cb683be",
  "epic-overview": "0a845095e447637c",
  "epic-page": "e0d24649d9a84ff9",
  "epic-page-note-head": "d2115725c09f1b4c",
  "epic-phase": "bbd490384e7acc14",
  "epic-picture": "38df83e50229d30b",
  "epic-pills": "d7171dc518d5ba81",
  "epic-prompt": "d126f77bf1269f8e",
  "epic-question": "efa956946c695a48",
  "epic-review": "0cbca8ccb8790866",
  "epic-run": "3f91f9172f33a998",
  "epic-run-row": "6f2ecab51382e5a4",
  "epic-section": "a2ca6c072fe0362e",
  "epic-send": "3702ddb132d41ebd",
  "epic-send-buttons": "8cb523b27d83fb96",
  "epic-state-filter": "9865ec7e2b10e371",
  "epic-status": "6adc1214a9facab5",
  "epic-step-output": "7549fab922c80668",
  "epic-summary": "857f12df0d75ff8f",
  "epic-text-box": "9b4fa166cf0dd4d1",
  "epic-thread": "d8f28336c0d9ff51",
  "epic-update": "48c83567f9e7b9e5"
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
