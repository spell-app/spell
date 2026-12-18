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
  "epic-actions": "57715f2fa0b20757",
  "epic-agents": "ceca761887984533",
  "epic-answer": "2aa033c0a3d0f086",
  "epic-aside": "dfa926fd6c7303f3",
  "epic-ask": "ebc343d534095d20",
  "epic-away-line": "ac99703f7dc85f8b",
  "epic-bells": "7d4bc7bda544a647",
  "epic-cards": "c46169144f767d35",
  "epic-change": "d4453862e8bb886a",
  "epic-choice-rows": "ca7e0096df95c363",
  "epic-choices": "264532d0fe28681f",
  "epic-choices-bar": "ee747961e1fb8bfb",
  "epic-clarify": "8a5427a7b8ce6c10",
  "epic-code": "45540d58c88640f0",
  "epic-comment-pane": "035b45b21eb182c4",
  "epic-commit": "57e84975183e3626",
  "epic-event": "cc47821eb9c15d4d",
  "epic-feature-set": "79dd35d07d2fdb4d",
  "epic-focus": "48b39f70dfd6101e",
  "epic-item": "2c1bd4cfb0edec16",
  "epic-kickoff": "0768227b0d4d86a5",
  "epic-link": "cb31d5fde4e6d0a1",
  "epic-list": "73008a358cac07f7",
  "epic-mark": "b5fe358141cef62d",
  "epic-net-effect": "7b97ada7162b2066",
  "epic-new-item": "05c7cf6bb125b395",
  "epic-note": "948ef0bc31d9b0ac",
  "epic-option-form": "9cc859c68f1a2e6f",
  "epic-original": "79b57af33cf5181a",
  "epic-overview": "1bf0c78d0f169350",
  "epic-page": "43c928c03d00caa9",
  "epic-page-note-head": "27e3db303e8be007",
  "epic-phase": "5967f302907a768e",
  "epic-picture": "9ecf6743439cb9f3",
  "epic-pills": "fa4186a34f5d8fc5",
  "epic-prompt": "626ec1c6227a16b6",
  "epic-question": "60c8e3ba7a142692",
  "epic-review": "ffc98b44000345df",
  "epic-run": "8ca17b8d10d0a585",
  "epic-run-row": "5e33fb30b42e463b",
  "epic-section": "aa693fe15c73d3a3",
  "epic-send": "71c85b9d322bc239",
  "epic-send-buttons": "3654b9c7c34040f4",
  "epic-state-filter": "da693f9b5d9c221d",
  "epic-status": "971bb64e23b39b09",
  "epic-step-output": "b61aa69d9321073e",
  "epic-summary": "8c49b18e4f5c39f3",
  "epic-text-box": "d343b377b62c4148",
  "epic-thread": "7c6769cb1a49a20b",
  "epic-update": "e69660a3ffedd091"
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
