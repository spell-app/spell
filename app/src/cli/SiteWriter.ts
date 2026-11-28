import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"

import { SRV } from "spell/server"
import { AddressRoutes } from "spell/util/AddressRoutes"
import { filledPattern, requiredParamsOf } from "spell/util/addressPattern"
import type { SitePageEntry } from "spell/parser/core/core.types"
import { SiteHeadTags } from "spell/app/app/run/SiteHeadTags"
import { SitePageShell } from "spell/app/app/components/spell-viewer/SitePageShell"
import {
  SHEETS_FOLDER,
  SITE_PAGE_KIND,
  SiteOnServer,
  type SitePageData
} from "spell/app/app/components/spell-viewer/SiteOnServer.server"
import { CLI } from "spell/app/cli"

/****************
 * ### `SiteWriter`
 * A Spell site WRITTEN OUT:  each of its addresses a page of plain files, which any web host serves
 * (epic `solid-2-final` P36, TLDR 92).
 * - What it writes into `folder`:
 *   - `<spell-viewer>` and the site's project, as `spell app preview viewer` does (`PreviewSite.buildViewer()`)
 *   - each address's page, `films/index.html` for `/films`:  the site's page drawn already (P15's drawings,
 *     `SiteOnServer`), so it paints before any script;  then `<spell-viewer>` starts over it, and the site runs
 *   - each page's head:  its title, words and picture for a shared link (`SiteHeadTags`), from what the page says of
 *     itself (`SiteHead`)
 *   - a picture of each page, `__pictures/<page>.png`, for a shared link (`og:image`), unless `pictures: false`
 *   - the sheets the pages link, `__sheets/<file>.css`
 *   - `sitemap.xml`:  every address written
 *   - `404.html`:  the site's not found page, which most hosts send for an address with no file;  its viewer then
 *     shows the page the address names, written out or not (`/films/99`)
 * - WHICH addresses (an address with a parameter can't be listed in full:  epic `solid-2-final` J129):
 *   - each page with no parameter it can't do without, its optional ones left out:  `/settings`, not `/settings/:tab?`
 *   - and each address the pages written link to that one of its pages has:  `/films/1`, linked from `/films`
 *   - up to `limit` pages
 * - How:  its own server over `folder` (the files, else the empty viewer page for `?shell`), and a headless page
 *   that runs the site there, address by address (`SiteOnServer`, through `SRV.Drawings`, its cache a folder of its
 *   own, emptied after).
 * - Hosting it anywhere is left out:  `serve()` shows it as a host would, on this machine.
 * - Node only;  `spell site write` (`siteWriteCommand()`).
 ****************/
export class SiteWriter {
  /** where the site is written */
  readonly folder: string

  /** the site's project:  `@spell/examples/StarWarsSite` */
  readonly projectId: string

  constructor({ folder, projectId }: { folder: string; projectId: string }) {
    this.folder = folder
    this.projectId = projectId
  }

  /**
   * Write the site -- see the class.
   * - `origin`:  where it will be, `https://galaxy.example.com`:  the sitemap's and shared links' addresses whole;
   *   none, written as paths (a sitemap's search engines want them whole)
   * - `onPage`:  told each address as it's written
   * - SIDE EFFECT:  `folder`'s `element/`, project, pages, `__sheets/`, `__pictures/` replaced;  the rest left
   * - throws `CLI.CliError` when the viewer's build fails, or the site's first page won't draw
   */
  async write(
    session: CLI.CliSession,
    { origin = "", limit = PAGE_LIMIT, pictures = true, build = true, onPage }: SiteWriteOptions = {}
  ): Promise<WrittenSite> {
    await new CLI.PreviewSite(this.folder).buildViewer(session, [this.projectId], { build })
    for (const folder of [SHEETS_FOLDER, PICTURES_FOLDER])
      rmSync(join(this.folder, folder), { recursive: true, force: true })
    // `/`, not `""`:  a viewer with no `base` keeps its site's address to itself
    const shell = {
      project: this.projectId,
      base: "/",
      elementUrl: ELEMENT_URL,
      title: this.projectId.split("/").pop()
    }
    writeFileSync(join(this.folder, SHELL_FILE), SitePageShell.html(shell))

    const { url, server } = await this.serve({ port: 0 })
    const cache = mkdtempSync(join(tmpdir(), "spell-site-"))
    const drawings = new SRV.Drawings({ folder: cache, waitMs: 0 })
    const drawer = new SiteOnServer({ pageUrl: (item) => `${url}${item.text.slice(1)}?shell` })
    drawings.add(drawer)
    const written: string[] = []
    try {
      const queue = ["/"]
      const seen = new Set(queue)
      let routes: AddressRoutes<SitePageEntry> | undefined
      const add = (address: string) => {
        if (seen.has(address) || seen.size >= limit) return
        seen.add(address)
        queue.push(address)
      }
      for (let address = queue.shift(); address !== undefined; address = queue.shift()) {
        const drawing = await this.draw(drawings, address, pictures)
        if (!drawing) {
          if (address === "/") throw new CLI.CliError(`${this.projectId}'s site didn't draw:  is it a site?`)
          session.err(`${address}:  didn't draw, left to the viewer`)
          continue
        }
        const data = drawing.data as SitePageData
        if (!routes) {
          routes = new AddressRoutes(data.pages, (page) => page.address)
          for (const page of data.pages) if (!requiredParamsOf(page.address).length) add(filledPattern(page.address))
        }
        for (const link of data.links) {
          const linked = addressIn(link, url)
          if (linked && routes.match(linked)) add(linked)
        }
        this.writePage(address, drawing, { origin, shell, hasPicture: !!data.picture })
        written.push(address)
        onPage?.(address)
      }
      const missing = await this.draw(drawings, NOT_FOUND_ADDRESS, false)
      if (missing) this.writePage(NOT_FOUND_ADDRESS, missing, { origin, shell, hasPicture: false })
      writeFileSync(join(this.folder, SITEMAP_FILE), sitemapOf(written, origin))
    } finally {
      await drawings.stop()
      server.server.close()
      rmSync(cache, { recursive: true, force: true })
    }
    return { pages: written, folder: this.folder }
  }

  /**
   * Serve `folder` as a host would, on loopback:  its files;  an address with none, its `404.html` (as a 404);
   * `?shell`, the empty viewer page, whatever the address (`write()`'s headless page).
   * - `port`:  default `SITE_PORT`;  `0` for any free one.
   */
  async serve({ port = SITE_PORT }: { port?: number } = {}): Promise<{ url: string; server: SRV.WebServer }> {
    const server = new SRV.WebServer({ mounts: [{ prefix: "/", dir: this.folder }] })
    server.router.use((request, reply, next) => {
      if (!("shell" in request.query)) return next()
      reply
        .noStore()
        .type("text/html; charset=utf-8")
        .send(readFileSync(join(this.folder, SHELL_FILE), "utf8"))
    })
    server.fallback.get("*", (_request, reply) =>
      reply.status(404).type("text/html; charset=utf-8").sendFile(join(this.folder, NOT_FOUND_FILE))
    )
    const { url } = await server.listen({ port })
    return { url: `${url}/`, server }
  }

  /** `address` drawn, settled;  `undefined` when it won't draw.  NEVER throws. */
  private draw(drawings: SRV.Drawings, address: string, picture: boolean): Promise<SRV.Drawing | undefined> {
    return drawings.draw({
      kind: SITE_PAGE_KIND,
      settings: { project: this.projectId, base: "/", picture },
      text: address
    })
  }

  /** `address`'s page, drawn as `drawing`, its sheets and picture beside it. */
  private writePage(
    address: string,
    drawing: SRV.Drawing,
    {
      origin,
      shell,
      hasPicture
    }: { origin: string; shell: Parameters<typeof SitePageShell.html>[0]; hasPicture: boolean }
  ): void {
    const data = drawing.data as SitePageData
    for (const [file, css] of Object.entries(data.sheets)) this.writeFile(`${SHEETS_FOLDER}/${file}`, css)
    const picture = hasPicture ? `/${PICTURES_FOLDER}/${slugOf(address)}.png` : undefined
    if (picture && data.picture) this.writeFile(picture.slice(1), Buffer.from(data.picture, "base64"))
    const isMissing = address === NOT_FOUND_ADDRESS
    const headTags = SiteHeadTags.html(
      SiteHeadTags.tagsFor(data.head ?? {}, {
        ...(origin && !isMissing && { url: `${origin}${address}` }),
        picture: picture && origin ? `${origin}${picture}` : picture,
        siteName: shell.title
      })
    )
    const pageSheets = data.pageSheets.map((file) => `/${SHEETS_FOLDER}/${file}`)
    const html = SitePageShell.html({ ...shell, title: data.title, headTags, pageSheets, drawing: drawing.markup })
    this.writeFile(isMissing ? NOT_FOUND_FILE : fileFor(address), html)
  }

  /** Write `text` at `path` in `folder`, its folders made. */
  private writeFile(path: string, text: string | Buffer): void {
    const file = join(this.folder, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, text)
  }
}

/** `SiteWriter.write()`'s options:  SEE it. */
export type SiteWriteOptions = {
  origin?: string
  /** the most pages written */
  limit?: number
  /** a picture of each page for a shared link:  default `true` */
  pictures?: boolean
  /** build `<spell-viewer>` first:  default `true`;  `false` takes its last build, when there is one */
  build?: boolean
  onPage?: (address: string) => void
}

/** What `SiteWriter.write()` wrote. */
export type WrittenSite = {
  /** each address written, in the order written */
  pages: string[]
  /** where */
  folder: string
}

/**
 * `spell site write <site> [--out <folder>] [--origin <url>] [--limit <n>] [--no-pictures] [--no-build] [--serve]`:
 * the site written out (`SiteWriter`), each page listed as it's written;  `--serve` shows it after, until `Ctrl-C`.
 * - Returns the exit code.
 */
export async function siteWriteCommand(arg: string, options: SiteWriteCommandOptions): Promise<number> {
  const session = new CLI.CliSession(options)
  const found = await CLI.resolveProject(arg)
  if (found.kind !== "project") throw new CLI.CliError(`\`spell site write\` takes one site's project, not ${arg}`)
  const projectId = found.project.projectId
  const folder = resolve(options.out ?? join("dist-sites", projectId.split("/").pop()!))
  const origin = (options.origin ?? "").replace(/\/+$/, "")
  if (origin && !/^https?:\/\/[^/]+$/.test(origin))
    throw new CLI.CliError(`--origin is where the site will be, e.g. https://galaxy.example.com, not ${origin}`)
  const writer = new SiteWriter({ folder, projectId })
  session.err(`Writing ${projectId}'s site into ${folder} ...`)
  const site = await writer.write(session, {
    origin,
    ...(options.limit !== undefined && { limit: options.limit }),
    pictures: options.pictures !== false,
    build: options.build !== false,
    onPage: (address) => session.out(address)
  })
  session.err(
    `${site.pages.length} pages, a sitemap and a not found page${origin ? "" : ";  --origin makes their addresses whole"}`
  )
  if (!options.serve) return CLI.EXIT.OK
  const { url, server } = await writer.serve()
  session.out(url)
  session.err(`The site is at ${url} -- Ctrl-C to stop`)
  await SRV.untilInterrupted(server.server)
  return CLI.EXIT.OK
}

/** `spell site write`'s flags. */
export type SiteWriteCommandOptions = CLI.GlobalOptions & {
  out?: string
  origin?: string
  limit?: number
  pictures?: boolean
  build?: boolean
  serve?: boolean
}

/** The most pages a site is written out with, unless told. */
const PAGE_LIMIT = 500

/** `<spell-viewer>`'s script, where `PreviewSite.buildViewer()` puts it. */
const ELEMENT_URL = "/element/spell-viewer.js"

/** The empty viewer page, what the headless page runs the site in. */
const SHELL_FILE = "__shell.html"

/** The pictures for shared links. */
const PICTURES_FOLDER = "__pictures"

/** The sitemap. */
const SITEMAP_FILE = "sitemap.xml"

/** The not found page. */
const NOT_FOUND_FILE = "404.html"

/** An address no site has a page at:  drawn, it's the site's not found page. */
const NOT_FOUND_ADDRESS = "/__spell-not-found"

/** `spell site write --serve`'s port, unless told:  beside the preview's 4848. */
export const SITE_PORT = 4849

/** The file `address`'s page is in:  `/` => `index.html`, `/films/1` => `films/1/index.html`. */
function fileFor(address: string): string {
  return join(...address.split("/").filter(Boolean).map(decodeURIComponent), "index.html")
}

/** A file name for `address`'s picture:  `/` => `index`, `/films/1` => `films-1`. */
function slugOf(address: string): string {
  return (
    address
      .split("/")
      .filter(Boolean)
      .join("-")
      .replace(/[^\w.-]+/g, "_") || "index"
  )
}

/** The site address `link` is, on the server at `url`:  `undefined` for one elsewhere, or not a page's. */
function addressIn(link: string, url: string): string | undefined {
  const at = new URL(link, url)
  if (at.origin !== new URL(url).origin || /\.[a-z0-9]+$/i.test(at.pathname)) return undefined
  if (at.pathname.startsWith("/__") || at.pathname.startsWith("/element/") || at.pathname.startsWith("/spaces/"))
    return undefined
  return at.pathname.replace(/\/+$/, "") || "/"
}

/** A sitemap of `addresses`, whole on `origin`. */
function sitemapOf(addresses: readonly string[], origin: string): string {
  const urls = addresses.map((address) => `  <url><loc>${escaped(`${origin}${address}`)}</loc></url>`).join("\n")
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`
}

/** `text` safe in XML. */
function escaped(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
