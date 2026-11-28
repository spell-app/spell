import type { ServerResponse } from "node:http"

import type { RouteModule } from "spell/server/page"
// Import directly:  spell's project groups and their addresses alone, without spaces' or spell's barrels
import "spell/app/spaces/models/projectGroups"
import { SpellUrls } from "spell/parser/spell/SpellUrls"
import { SiteHeadTags } from "spell/app/app/run/SiteHeadTags"
import { SiteOnServer, SHEETS_FOLDER, SITE_PAGE_KIND, type SitePageData } from "./SiteOnServer.server"
import { SitePageShell } from "./SitePageShell"

/**
 * The app's site route module (its part of the page server's settings, `"pageServer": { "routes" }`):
 * a Spell site STREAMED from the page server (epic `solid-2-final` P36, TLDR 91).
 * - `GET /sites/<project>/<address>`:  the site's page at that address, e.g. `/sites/@spell/examples/StarWarsSite/films`
 *   1. drawn in the server's headless page (`SiteOnServer`), and sent as soon as the program has drawn:
 *      the page paints before any script, its places perhaps still reading
 *   2. then, once its places have answered, their drawing, put in place by one small inline script
 *   3. then `<spell-viewer>`'s script, which draws again in place of the server's drawing (`DOMSpellViewerElement`)
 *   - the head carries what the page says of itself (`SiteHead`, `SiteHeadTags`)
 *   - a page the server can't draw is sent as the empty viewer page, which draws for itself
 * - `?shell`:  that empty viewer page alone, what the headless page itself opens
 * - `/sites/<project>/__sheets/<file>.css`:  the sheets the drawings link, kept from the drawings sent
 * - The drawer is also the page server's (`SRV.Drawings`, kind `site-page`):  `POST /api/server/drawings/site-page`
 *   draws one too.
 * - A server with no drawings (spell-epic's own, `SPELL_DRAWINGS=0`) skips it all.
 * - NEVER cached:  a site's places change, so each request draws it afresh.
 */
const siteRoutes: RouteModule = {
  name: "streamed sites",
  setup({ router, drawings, info }) {
    if (!drawings) return
    const drawer = new SiteOnServer({
      pageUrl: (item) => `http://127.0.0.1:${info.port}${siteBase(String(item.settings.project))}${item.text}?shell`
    })
    drawings.add(drawer)
    const sheets = new Map<string, string>()

    router.get(`${SITES}/*`, async (request, reply, next) => {
      const found = siteFor(request.path)
      if (!found) return next()
      const { projectId, address } = found
      const base = siteBase(projectId)
      if (address.startsWith(`/${SHEETS_FOLDER}/`)) {
        const sheet = sheets.get(address.slice(SHEETS_FOLDER.length + 2))
        if (sheet === undefined) return void reply.status(404).end()
        return void reply
          .type("text/css; charset=utf-8")
          .set("Cache-Control", "max-age=31536000, immutable")
          .send(sheet)
      }
      const shell = { project: projectId, base, elementUrl: ELEMENT_URL, title: projectId.split("/").pop() }
      if ("shell" in request.query)
        return void reply.noStore().type("text/html; charset=utf-8").send(SitePageShell.html(shell))

      const raw = reply.raw
      let started = false
      const start = (data: SitePageData, markup: string) => {
        for (const [file, css] of Object.entries(data.sheets)) sheets.set(file, css)
        trimmed(sheets)
        started = true
        raw.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" })
        const headTags = SiteHeadTags.html(SiteHeadTags.tagsFor(data.head ?? {}))
        const pageSheets = data.pageSheets.map((file) => `${base}/${SHEETS_FOLDER}/${file}`)
        written(raw, SitePageShell.head({ ...shell, headTags, pageSheets, title: data.title }))
        written(raw, SitePageShell.viewer({ ...shell, drawing: markup }))
      }
      try {
        const item = { kind: SITE_PAGE_KIND, settings: { project: projectId, base }, text: address }
        const settled = await drawer.drawInStages(item, {
          onFirst: (first) => start(first.data as SitePageData, first.markup)
        })
        const data = settled.data as SitePageData
        for (const [file, css] of Object.entries(data.sheets)) sheets.set(file, css)
        if (!started) start(data, settled.markup)
        else written(raw, SitePageShell.settled(settled.markup))
      } catch (error) {
        console.error(`streamed sites:  ${request.path} wasn't drawn;  sent the page as it draws for itself`, error)
        if (!started) return void reply.noStore().type("text/html; charset=utf-8").send(SitePageShell.html(shell))
      }
      raw.end(SitePageShell.end(shell))
    })
  }
}
export default siteRoutes

/** Where the streamed sites are:  `/sites/<project>/...`. */
const SITES = "/sites"

/** `<spell-viewer>`'s script, as the page server serves the app's element build (`"engineRoutes"`). */
const ELEMENT_URL = "/element/spell-viewer.js"

/** The most sheets kept for the drawings sent:  the oldest go first. */
const SHEETS_KEPT = 2_000

/** Where project `projectId`'s site is:  `/sites/@spell/examples/StarWarsSite`. */
function siteBase(projectId: string): string {
  return `${SITES}/${projectId}`
}

/**
 * The project and site address `path` names, `/sites/@spell/examples/StarWarsSite/films/1` =>
 * `{ projectId: "@spell/examples/StarWarsSite", address: "/films/1" }`;  `undefined` for no project's.
 */
function siteFor(path: string): { projectId: string; address: string } | undefined {
  try {
    const { projectId, rest } = SpellUrls.split(decodeURIComponent(path.slice(SITES.length + 1)))
    return { projectId, address: `/${rest}` }
  } catch {
    return undefined
  }
}

/** Write `text` to `raw` at once:  a piece of a streamed page. */
function written(raw: ServerResponse, text: string): void {
  raw.write(text)
}

/** `sheets` with the oldest taken out, past `SHEETS_KEPT`. */
function trimmed(sheets: Map<string, string>): void {
  for (const file of sheets.keys()) {
    if (sheets.size <= SHEETS_KEPT) return
    sheets.delete(file)
  }
}
