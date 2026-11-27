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
  "epic-actions": "2c8712963d614e10",
  "epic-agents": "65e772e867a90f71",
  "epic-answer": "1d40260e13f9447a",
  "epic-aside": "b9a7bcff27842e47",
  "epic-ask": "83323c0bf05f4f1d",
  "epic-away-line": "7b45f69f567d7592",
  "epic-bells": "fc8191effc01eb62",
  "epic-cards": "3a1a6b3346706bf9",
  "epic-change": "4826d765f2494573",
  "epic-choice-rows": "638a003dc140e4fd",
  "epic-choices": "f22fc346294a4826",
  "epic-choices-bar": "729937a7d03bb448",
  "epic-clarify": "38af2831dd7644a4",
  "epic-code": "6b76e91b74317ab6",
  "epic-comment-pane": "0413d2285281f6b6",
  "epic-commit": "600f2fdc53b77b45",
  "epic-event": "a7f6767cfb104c73",
  "epic-feature-set": "708833329f450b43",
  "epic-focus": "95846f69a92ddf04",
  "epic-item": "7dc7e9a9ee89404e",
  "epic-kickoff": "a007d2f1ade53324",
  "epic-link": "6ad5279fb1a0762b",
  "epic-list": "1742456f72773f88",
  "epic-mark": "c94f8c79a634e5d1",
  "epic-net-effect": "15a7fe5d006f6a7a",
  "epic-new-item": "31af1a9492ad4834",
  "epic-note": "dad539fcae8959d8",
  "epic-option-form": "45ba659d24c0d9d5",
  "epic-original": "f1e239076fc6ab2b",
  "epic-overview": "8dbd7a2cd54dc315",
  "epic-page": "bc68c3ab286f79f9",
  "epic-page-note-head": "3438008d486d9fe3",
  "epic-phase": "4666107de89c8544",
  "epic-picture": "35f5d72001abc576",
  "epic-pills": "8c1657200cfd7026",
  "epic-prompt": "814c9446ae6785e9",
  "epic-question": "7d33e3f88b954fb7",
  "epic-review": "38ae4972dd2d96f2",
  "epic-run": "b5ffded3992e633e",
  "epic-run-row": "2ae5bd2a04057013",
  "epic-section": "3b83026f9f4938a9",
  "epic-send": "8d8b8147384b8cc8",
  "epic-send-buttons": "250dc508506a2a8b",
  "epic-state-filter": "7693fd21312e5605",
  "epic-status": "87d422afb19dfc2e",
  "epic-step-output": "41e5f624c37e6926",
  "epic-summary": "f0d7c1c1c8c8520b",
  "epic-text-box": "dbcfa8703560d34d",
  "epic-thread": "a3c4a2e7a81859bc",
  "epic-update": "cbab43fbc1dafb45"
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
