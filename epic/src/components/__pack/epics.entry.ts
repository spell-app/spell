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
  "epic-agents": "d3c81aac2dea0115",
  "epic-answer": "62d3bf38a59684b2",
  "epic-aside": "a8e414a1a37c9077",
  "epic-ask": "0d61ab1d9e09e164",
  "epic-away-line": "951d934ad3d45189",
  "epic-bells": "0fbefecfa91bcde2",
  "epic-cards": "cb7554bf29bdf48c",
  "epic-change": "ceb479eba4db9dcc",
  "epic-choice-rows": "93d299d89b8dabec",
  "epic-choices": "0303acd41ae35b6d",
  "epic-choices-bar": "ba06539435885e92",
  "epic-clarify": "06a2cf49b91f36c9",
  "epic-code": "3d4f39db99d9f266",
  "epic-comment-pane": "c13e44e59708e068",
  "epic-commit": "fcee2d241b15b19d",
  "epic-event": "e0bb7430c319bc07",
  "epic-feature-set": "f48b54086b5903b4",
  "epic-focus": "2a62bf165503bce9",
  "epic-item": "f40bc05193af4689",
  "epic-kickoff": "9d3556f438adc095",
  "epic-link": "b3b2c238ac0e7f68",
  "epic-list": "24c4e22c17d2cbc2",
  "epic-mark": "2c88b7916978eb8d",
  "epic-net-effect": "775c4558d04547aa",
  "epic-new-item": "fa5125441a28c49d",
  "epic-note": "77283e1587695274",
  "epic-option-form": "3f9f0f48fae7430e",
  "epic-original": "64222fab75b8f490",
  "epic-overview": "139a297efe81cc89",
  "epic-page": "5c6dae9655d2d30e",
  "epic-page-note-head": "7d68e47fdbde0774",
  "epic-phase": "b0a76fcd03fc8bae",
  "epic-picture": "0f13e5c20ab4577b",
  "epic-pills": "00ad276554934072",
  "epic-prompt": "66a755c9e357d8a0",
  "epic-question": "0341d83a65a97c85",
  "epic-review": "daf779d3cee82679",
  "epic-run": "ecb3144d5ea9d0bf",
  "epic-run-row": "a0704e76f3ef5a03",
  "epic-section": "3093992047e6b057",
  "epic-send": "9a63493ad193da73",
  "epic-send-buttons": "856da79890007a77",
  "epic-state-filter": "12c181be5c29d00a",
  "epic-status": "b4c10b3d00225e3e",
  "epic-step-output": "e46366d4f1c8c96f",
  "epic-summary": "a34b2f1bffe6c5f2",
  "epic-text-box": "24e975c99085573c",
  "epic-thread": "09be8091ceaa3c84",
  "epic-update": "80664c69985fed3f"
}

/** Import family `folder`'s module, which defines its tags. */
function loadFamily(folder: string): Promise<unknown> {
  const url = new URL(`./epics/${folder}.js?v=${FAMILIES[folder] ?? ""}`, BASE)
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
