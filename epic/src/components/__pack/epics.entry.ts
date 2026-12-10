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
  "epic-actions": "3beb1a1f248e7e13",
  "epic-agents": "1e2a583b10bfae3e",
  "epic-answer": "d3fa920a6d6a0d34",
  "epic-aside": "62b0d74b6da1516c",
  "epic-ask": "1b2dae181d9fd72d",
  "epic-away-line": "6bd472abf3f4c6fb",
  "epic-bells": "23a8f71615581038",
  "epic-cards": "021bbb617671e8a7",
  "epic-change": "e9aadf42c60b3a36",
  "epic-choice-rows": "b648dc0a6742c57e",
  "epic-choices": "c1fdfb294f09ad4c",
  "epic-choices-bar": "4317f0341837798c",
  "epic-clarify": "9d02c3ef7e6d22c8",
  "epic-code": "279356c835725f3c",
  "epic-comment-pane": "5385e6eaeca58380",
  "epic-commit": "a3f13fe9aeb62b08",
  "epic-event": "3354262afa476105",
  "epic-feature-set": "3ba5e0e8e224fecb",
  "epic-focus": "1c02413290b31cb4",
  "epic-item": "6a00906fa13306ac",
  "epic-kickoff": "f5870cbb6dc49662",
  "epic-link": "08d75dead80189de",
  "epic-list": "08c538e0ea05d939",
  "epic-mark": "b188910163bd5829",
  "epic-net-effect": "f5a423182e843e0b",
  "epic-new-item": "0cf916a3672600e3",
  "epic-note": "22d519517168e5d4",
  "epic-option-form": "dba828c579ce92b1",
  "epic-original": "e2f6879ad1d27321",
  "epic-overview": "30adb0291176bae1",
  "epic-page": "00154b94683326de",
  "epic-page-note-head": "70b0f373c3cc31ed",
  "epic-phase": "af76ef9c8d598edb",
  "epic-picture": "12cafe57a178acc6",
  "epic-pills": "6b336028a220b628",
  "epic-prompt": "99e5ee062dddf60e",
  "epic-question": "7fdd3eaf26ded128",
  "epic-review": "44b64777ddbc7942",
  "epic-run": "fdd9dde6a48884b3",
  "epic-run-row": "6352dcf2c39f1e8b",
  "epic-section": "90a075764db8d5fc",
  "epic-send": "3f25e914921902a3",
  "epic-send-buttons": "88ed5cae4d5edf0a",
  "epic-state-filter": "e57b984e70a65baf",
  "epic-status": "393db3fdb8e44359",
  "epic-step-output": "155e8627dcd775ab",
  "epic-summary": "95755521711c6b7f",
  "epic-text-box": "c66cec4eab00e565",
  "epic-thread": "35d98af20678953c",
  "epic-update": "8ab16bad6b43eda9"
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
