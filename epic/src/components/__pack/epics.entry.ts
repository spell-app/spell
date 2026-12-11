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
  "epic-actions": "4aa85bf58b4fadfe",
  "epic-agents": "eef4142652d09cc4",
  "epic-answer": "f40d1f1b0592d88a",
  "epic-aside": "1c277a56221b04ec",
  "epic-ask": "2e7343c87f9306c1",
  "epic-away-line": "2475a5e5b321be7a",
  "epic-bells": "47e39d30a1dd278d",
  "epic-cards": "0bbb8b7987b849cb",
  "epic-change": "97ef7e7030841391",
  "epic-choice-rows": "61a16f4a29cf9fd7",
  "epic-choices": "b686db0b70a6c68a",
  "epic-choices-bar": "275f819fc1f1a937",
  "epic-clarify": "a0fe27c6197f1134",
  "epic-code": "6f5b46b1995692da",
  "epic-comment-pane": "fdc026923b5c8f91",
  "epic-commit": "3a448142b3c90225",
  "epic-event": "352b6c6746e28cf5",
  "epic-feature-set": "da36e9a426729629",
  "epic-focus": "272b0573720bc82e",
  "epic-item": "6c843b31900bf18a",
  "epic-kickoff": "54df60955b3b4413",
  "epic-link": "9d32319e35c42376",
  "epic-list": "9d1d53d906c727ba",
  "epic-mark": "d42b2d5b9e724264",
  "epic-net-effect": "90581567ffbd0269",
  "epic-new-item": "05d53338bf2c2a29",
  "epic-note": "c21caf62f1ca8a48",
  "epic-option-form": "dc5bae7dbe4485b9",
  "epic-original": "ebde28bb1aeedd8d",
  "epic-overview": "eac22b78043fdfde",
  "epic-page": "d71d6b17304ca20a",
  "epic-page-note-head": "c898ab229bafac7b",
  "epic-phase": "213a25d2a1a99552",
  "epic-picture": "76b73e89334943c1",
  "epic-pills": "cf83db750b60d185",
  "epic-prompt": "7ca3d7f9b948f77c",
  "epic-question": "872c4034c4f5d2d0",
  "epic-review": "cd605ba24cb85176",
  "epic-run": "5a3f7e05b33f1529",
  "epic-run-row": "3ba714b2e6c76661",
  "epic-section": "049346ce484884f5",
  "epic-send": "df4543a0d53a4f40",
  "epic-send-buttons": "ae8b754a7a8ef7f8",
  "epic-state-filter": "b109153d46dce2ec",
  "epic-status": "e32b038570fbb49b",
  "epic-step-output": "cab6ed93c769766d",
  "epic-summary": "a348d4971803d75e",
  "epic-text-box": "7e6650183d856d49",
  "epic-thread": "1f8df3737c2e9cb0",
  "epic-update": "f826fad57ba992d4"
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
