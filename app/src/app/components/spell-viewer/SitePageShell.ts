/****************
 * ### `SitePageShell`
 * The page a Spell site's address is answered with:  a `<spell-viewer>` running the site, under `base`
 * (epic `solid-2-final` P36), as the Spell UI site's own page is (`ui/docs/index.html`), for any site.
 * - Plain text in, HTML out:  no DOM, so node writes it, for the page server's streamed site route and for a site
 *   written out.
 * - In PIECES, in the order a page streams (`head()`, `viewer()`, `settled()`, `end()`):
 *   1. the head:  its title and head tags, the sheets the drawing links, the colour scheme before first paint
 *   2. the viewer:  drawn already (a declarative shadow root, so it paints before any script), or empty
 *   3. optionally, the settled drawing, once its places answered:  ONE small inline script puts it in place of the
 *      first (`setHTMLUnsafe()`, which takes declarative shadow roots), before the viewer's own script loads
 *   4. the end:  the script that loads `<spell-viewer>`, which draws again in place of what the server drew
 *      (`DOMSpellViewerElement`, "Drawn on the server")
 * - `html()` is them all at once.
 ****************/
export const SitePageShell = {
  /** The page whole:  `head()`, `viewer()`, `end()`. */
  html(page: ShellPage): string {
    return SitePageShell.head(page) + SitePageShell.viewer(page) + SitePageShell.end(page)
  },

  /** Up to the body's start:  the page's head. */
  head({ title, headTags = "", pageSheets = [], lang = "en" }: ShellPage): string {
    const sheets = pageSheets.map((href) => `    <link rel="stylesheet" href="${escaped(href)}" />`).join("\n")
    return `<!doctype html>
<html lang="${escaped(lang)}">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="color-scheme" content="light dark" />
    ${headTags.includes("<title") ? "" : `<title>${escaped(title ?? "")}</title>`}
${headTags}
${sheets}
    <script>
      // before first paint:  the scheme the person picked, as every docs page does (\`ThemePreference.HEAD_SCRIPT\`)
      try {
        var s = localStorage.getItem("spell-site:scheme")
        if (s === "light" || s === "dark") {
          document.documentElement.classList.add("ui-" + s)
          document.documentElement.style.colorScheme = s
        }
      } catch (e) {}
    </script>
    <style>
      body { margin: 0; }
      spell-viewer { display: block; min-height: 100dvh; background: Canvas; color: CanvasText; }
    </style>
  </head>
  <body>
`
  },

  /** The viewer:  `drawing`, the server's (`SiteOnServer`), else an empty one for `project` under `base`. */
  viewer({ project, base, drawing }: ShellPage): string {
    return drawing
      ? `    ${drawing}\n`
      : `    <spell-viewer project="${escaped(project)}" base="${escaped(base)}"></spell-viewer>\n`
  },

  /**
   * The settled drawing, streamed after the first:  its viewer's shadow root put in place of the first's.
   * - `drawing`:  the settled `<spell-viewer>`'s markup;  only its shadow root is taken.
   * - Before the viewer's script:  once that runs, the viewer draws for itself.
   */
  settled(drawing: string): string {
    const inner = /^\s*<spell-viewer[^>]*><template shadowrootmode=/.test(drawing) ? shadowRootIn(drawing) : undefined
    if (inner === undefined) return ""
    // `<` written as `<`:  no `</script>` in the JSON ends the tag early
    const json = JSON.stringify(inner).replace(/</g, "\\u003c")
    return `    <script>
      // the places answered:  the settled drawing in place of the first
      document.querySelector("spell-viewer")?.shadowRoot?.setHTMLUnsafe(${json})
    </script>
`
  },

  /** From the viewer's script to the end:  `<spell-viewer>` loaded, the theme it wears following the page's scheme. */
  end({ base, elementUrl }: ShellPage): string {
    return `    <script type="module">
      const viewer = document.querySelector("spell-viewer")
      viewer.setAttribute("base", ${JSON.stringify(base)})
      const root = document.documentElement.classList
      const device = matchMedia("(prefers-color-scheme: dark)")
      const wearScheme = () => {
        const dark = root.contains("ui-dark") || (!root.contains("ui-light") && device.matches)
        viewer.setAttribute("theme", dark ? "dark" : "light")
      }
      wearScheme()
      new MutationObserver(wearScheme).observe(document.documentElement, { attributeFilter: ["class"] })
      device.addEventListener("change", wearScheme)
      await import(${JSON.stringify(elementUrl)})
    </script>
  </body>
</html>
`
  }
}

/** What the page shows:  SEE `SitePageShell`. */
export type ShellPage = {
  /** the site's project:  `@spell/examples/StarWarsSite` */
  project: string
  /** the address the site is under, no `/` at its end (`""` for a domain's own):  `/sites/@spell/examples/StarWarsSite` */
  base: string
  /** where `<spell-viewer>`'s script is:  `/element/spell-viewer.js` */
  elementUrl: string
  /** the page's title, when its head tags have none */
  title?: string
  /** its head tags, as HTML (`SiteHeadTags.html()`) */
  headTags?: string
  /** the sheets the drawing's page links, in order:  `/__sheets/<file>.css` */
  pageSheets?: string[]
  /** the viewer as the server drew it (`SiteOnServer`):  none, an empty one */
  drawing?: string
  /** the page's language */
  lang?: string
}

/**
 * The viewer's own shadow root's content in `drawing`:  what's between its first template's start and the template
 * that closes it, counted, as nested shadow roots are templates too.  `undefined` for none.
 */
function shadowRootIn(drawing: string): string | undefined {
  const start = drawing.indexOf(">", drawing.indexOf("<template")) + 1
  const tag = /<(\/?)template\b[^>]*>/g
  tag.lastIndex = start
  let depth = 1
  for (let match = tag.exec(drawing); match; match = tag.exec(drawing)) {
    depth += match[1] ? -1 : 1
    if (!depth) return drawing.slice(start, match.index)
  }
  return undefined
}

/** `text` safe inside an attribute's quotes, or a tag's text. */
function escaped(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
}
