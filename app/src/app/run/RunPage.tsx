import type { JSX } from "@solidjs/web"

// Import directly, NOT through the `spell/server` barrel, which is the server's node code
import { joinLiveChannel } from "spell/server/liveClient"
// Import directly, NOT through the `spell/parser/spell` barrel, which would pull in the whole parser.
import { SpellUrls } from "spell/parser/spell/SpellUrls"
// Import directly, NOT through the `spell/app/app/runner` barrel, which would pull in `runCompiled()`, and so `core`.
import { SpellAppRunner } from "spell/app/app/runner/SpellAppRunner"
import { projectSource } from "spell/app/app/components/spell-viewer/projectSource"
import { RunSiteHost, type OpenedFile } from "./RunSiteHost"
import { TabIcons } from "./TabIcons"

import "./RunPage.css"

/****************
 * ### `<RunPage>`
 * Preview, `/preview/<project>[/<site address>]`:  a project's app alone, nothing of Spell round it -- no menus, no
 * Run / Edit bar, no runner toolbar (epic `spell-main` P3;  the editor's Preview, epic `editor` I327:  "show the app in
 * 'build' mode in a new tab so we can see things without the spell editor chrome").
 * - The editor's Run › Preview opens it;  the project card's "Update picture" runs it in a phone's screen;  an org
 *   group's own page (`/@acme/org-spell`) is it too.  Every `/run/` address is the editor in Run instead.
 * - Was the run page at `/run/` (epic `solid-2-final` P12), with a slim Run / Edit bar:  that bar is deleted.
 * - It runs what the spell server built of the project, as `<spell-viewer project>` does (`projectSource()`):
 *   the server compiles one whose built files are missing.
 * - The runner is `<spell-viewer>`'s, `<SpellAppRunner>`, with no toolbar.
 * - A site keeps its address in the page's, under `/preview/<project>`:  `/preview/<project>/films/4` (`RunSiteHost`);
 *   so a reload, a copied address or another tab is Preview still.  A page file's address,
 *   `/preview/<project>/films.spell`, opens its page (`opened`) and turns to the site's address of it.
 * - It joins the page server's live channel (`joinLiveChannel()`), as the editor does, through the editor's server:
 *   the runner's waiting box hears each step of the project being made ready to run (epic `editor` P45).
 * - NEVER imports the editor, the parser or `spell/parser/core`:  `build.test.ts` pins what `preview.html` loads.
 ****************/
export function RunPage(props: RunPageProps): JSX.Element {
  joinLiveChannel()
  const editUrl = `/edit/${SpellUrls.encodeAddress(props.address)}`
  const siteHost = new RunSiteHost(
    `${PREVIEW_PREFIX}${SpellUrls.encodeAddress(props.projectId)}`,
    document,
    props.opened,
    {
      tabIcons: new TabIcons(document),
      // the site's page title, when it says one, names the tab:  else the project's folder, as `index.tsx` named it
      titlesTab: true
    }
  )
  return (
    <div class="RunPage">
      <SpellAppRunner
        source={projectSource(props.projectId)}
        toolbar={false}
        fluid={false}
        runtimeUrl={props.runtimeUrl}
        builtInsUrl={props.builtInsUrl}
        siteHost={() => siteHost}
        // a Type Explorer link:  its file, in the editor
        onOpen={(href) => location.assign(`/edit/${href.replace(/^spell:\//, "").replace(/#.*$/, "")}`)}
        editUrl={editUrl}
      />
    </div>
  )
}

/** Preview's address prefix:  spaces' `PREVIEW_PREFIX` (`editorPaths.ts`), a copy. */
export const PREVIEW_PREFIX = "/preview/"

/** Props for `<RunPage>`. */
export type RunPageProps = {
  /** The address the page's URL names, decoded:  `@spell/examples/StarWarsSite/films/4`, a file's, or a project's. */
  address: string
  /** The project it names:  `@spell/examples/StarWarsSite`. */
  projectId: string
  /** The project's file the address names, and the pages it declares:  `/home.spell` (`OpenedFile.of()`). */
  opened?: OpenedFile
  /** URL of `spell-runtime.js`, the program's `@spell/core`. */
  runtimeUrl: string
  /** URL of the built-in types' scope pack, `core.scopes.js`, for the Type Explorer. */
  builtInsUrl: string
}
