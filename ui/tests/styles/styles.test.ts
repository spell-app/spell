import { describe, expect, it, onTestFinished } from "vite-plus/test"

import * as UIT from "spell/ui/components/components.types"
import { AnimationNames } from "spell/ui/runtime"
import {
  breakpoints,
  colorsCSS,
  fallbackCSS,
  foundationCSS,
  pageCSS,
  shadowFoundationCSS,
  sizes,
  utilitiesCSS
} from "spell/ui/styles"
import { StyleGenerator } from "spell/ui/styles/StyleGenerator"
import { SHEET_WORDS } from "spell/ui/styles/sheetWords"

import { Fixture } from "spell/test-helpers/Fixture"

import layersRaw from "spell/ui/styles/layers.css?raw"
import tokensRaw from "spell/ui/styles/tokens.css?raw"
import colorsRaw from "spell/ui/styles/colors.css?raw"
import colorsSharedRaw from "spell/ui/styles/colors.shared.css?raw"
import sizesRaw from "spell/ui/styles/sizes.css?raw"
import sizesSharedRaw from "spell/ui/styles/sizes.shared.css?raw"
import utilitiesRaw from "spell/ui/styles/utilities.css?raw"
import animationsRaw from "spell/ui/styles/animations.css?raw"
import mediaRaw from "spell/ui/styles/media.css?raw"
import classicThemeCSS from "spell/ui/styles/themes/classic.css?inline"
import darkThemeCSS from "spell/ui/styles/themes/dark.css?inline"

/**
 * The CSS foundation, in a real browser:  sheets adopted into the document and into shadow roots.
 * - Page-level sheets are adopted per test and removed again, so the fallback tests can run without them.
 * - Design tests that depend on `light-dark()` resolving where USED read the `?raw` sheets:
 *   the barrel's `?inline` sheets are only faithful once `css.lightningcss.targets` is modern (see `index.ts`).
 */

/** Every `.css` file under `src/styles/`, as written;  not the archived themes, which nothing loads or tests. */
const RAW_SHEETS = import.meta.glob<string>(["./**/*.css", "!./themes/archive/**"], {
  base: "/src/styles",
  query: "?raw",
  import: "default",
  eager: true
})

/**
 * 14.5 KB:  the gzip budget for `foundationCSS`.
 * - Was 12 KB;  the per-colour `-on` / `-inverted-on` contrast tokens and their remaps added ~0.65 KB.
 * - Was 13 KB;  the shared `font` and `link` looks every element takes (epic `ui-gaps` P3) went 8 bytes over it.
 * - Was 13.5 KB;  every theme's code colours, their recipe from its own colours (epic `debut` P22), added ~0.28 KB.
 * - Was 14 KB;  the shared `shadow`, `width`, `min-width`, `max-width` and `font="heavy"` (epic `language` P35)
 *   went 32 bytes over it.
 */
const FOUNDATION_GZIP_BUDGET = 14.5 * 1024

/** `true` when Vite's Lightning CSS lowered `light-dark()` in the barrel's sheets (default targets). */
const LIGHT_DARK_LOWERED = colorsCSS.includes("--lightningcss-light")

/** Raw sheets, so `light-dark()` survives whatever the Lightning CSS targets. */
const RAW_FOUNDATION = [layersRaw, tokensRaw, colorsRaw, colorsSharedRaw, sizesRaw, sizesSharedRaw, utilitiesRaw]

/** What a shadow root adopts of `RAW_FOUNDATION`:  no token sheet's page part. */
const RAW_SHADOW_FOUNDATION = [layersRaw, colorsSharedRaw, sizesSharedRaw, utilitiesRaw]

////////////////
// ## The foundation
////////////////

describe("foundationCSS", () => {
  it("declares --ui-font-size in px", () => {
    adoptIntoPage(foundationCSS)
    expect(property(document.documentElement, "--ui-font-size")).toBe("16px")
  })

  it("resolves derived hue tokens to colours", () => {
    adoptIntoPage(foundationCSS)
    const base = Fixture.render(`<span style="color: var(--ui-red)"></span>`)
    const hover = Fixture.render(`<span style="color: var(--ui-red-hover)"></span>`)
    expect(getComputedStyle(hover).color).toMatch(/^(oklch|rgb|color)\(/)
    expect(getComputedStyle(hover).color).not.toBe(getComputedStyle(base).color)
  })

  it("remaps a hue class onto the generic --ui-color tokens", () => {
    adoptIntoPage(foundationCSS)
    const red = Fixture.render(`<span style="color: var(--ui-red-text)"></span>`)
    const remapped = Fixture.render(`<span class="ui red" style="color: var(--ui-color-text)"></span>`)
    expect(getComputedStyle(remapped).color).toBe(getComputedStyle(red).color)
  })

  it("remaps sizes onto --ui-scale;  medium is a real no-op size", () => {
    adoptIntoPage(foundationCSS)
    const large = Fixture.render(`<div class="ui large"><span class="ui medium"></span></div>`)
    expect(property(large, "--ui-scale")).toBe(String(sizes.large))
    expect(property(large.firstElementChild!, "--ui-scale")).toBe("1")
  })

  it("lays out .ui-stack as a flex column", () => {
    adoptIntoPage(foundationCSS)
    const style = getComputedStyle(Fixture.render(`<div class="ui-stack"><p>a</p><p>b</p></div>`))
    expect(style.display).toBe("flex")
    expect(style.flexDirection).toBe("column")
  })

  it("cloaks undefined custom elements", () => {
    adoptIntoPage(foundationCSS)
    const wrapper = Fixture.render(`<div class="ui-cloak"><ui-styles-never-defined></ui-styles-never-defined></div>`)
    expect(getComputedStyle(wrapper).opacity).toBe("0")
    expect(getComputedStyle(Fixture.render(`<div class="ui-cloak"><p>ready</p></div>`)).opacity).toBe("1")
  })

  it("renders the CSS-only tooltip, coloured by data-variation", () => {
    adoptIntoPage(pageCSS)
    // what a page with no script gets:  the runtime has it stand down (`DataTooltips`)
    document.documentElement.removeAttribute("data-ui-top-layer-tooltips")
    const button = Fixture.render(`<button data-tooltip="Add users" data-variation="red">+</button>`)
    const bubble = getComputedStyle(button, "::after")
    expect(bubble.content).not.toBe("none")
    expect(bubble.position).toBe("absolute")
    const red = Fixture.render(`<span style="color: var(--ui-red)"></span>`)
    expect(bubble.backgroundColor).toBe(getComputedStyle(red).color)
  })

  it("resolves the custom-media breakpoints at build time", () => {
    expect(utilitiesCSS).not.toContain("--ui-mobile")
    expect(utilitiesCSS).toContain("768px")
  })
})

describe("shadowFoundationCSS", () => {
  it("resolves page tokens and remaps inside a shadow root", () => {
    adoptIntoPage(foundationCSS)
    const inner = renderShadow(`<b class="ui red"></b>`, shadowFoundationCSS)
    expect(property(inner, "--ui-font-size")).toBe("16px")
    expect(getComputedStyle(inner).display).not.toBe("")
    const red = Fixture.render(`<span style="color: var(--ui-red)"></span>`)
    inner.style.color = "var(--ui-color)"
    expect(getComputedStyle(inner).color).toBe(getComputedStyle(red).color)
  })

  it("falls back to :host tokens when the page never loaded them", () => {
    const inner = renderShadow(`<b></b>`, [...shadowFoundationCSS, ...fallbackCSS])
    expect(property(document.documentElement, "--ui-font-size")).toBe("")
    expect(property(inner, "--ui-font-size")).toBe("16px")
    expect(property(inner, "--ui-size-large")).toBe(String(sizes.large))
  })

  it("lets a wrapper override a token for the components inside it", () => {
    adoptIntoPage(foundationCSS)
    const inner = renderShadow(`<b></b>`, shadowFoundationCSS, `style="--ui-font-size: 20px"`)
    expect(property(inner, "--ui-font-size")).toBe("20px")
  })

  // solid-2-final P3:  `:root` matches nothing in a shadow root, so its 30 KB of tokens only cost style work there
  it("adopts no :root rule and no @property:  the tokens come from the page, by inheritance", () => {
    for (const sheet of toSheets(shadowFoundationCSS)) {
      const selectors = styleRules(sheet.cssRules).map((rule) => rule.selectorText)
      expect(selectors.filter((selector) => /:root\b/.test(selector))).toEqual([])
      expect(styleRules(sheet.cssRules, CSSPropertyRule)).toEqual([])
    }
  })

  it("adopts no :host copy of the tokens unless the page has none (the fallback parts)", () => {
    for (const css of shadowFoundationCSS) expect(css).not.toContain("--ui-sheet-")
    for (const css of fallbackCSS) expect(css).toMatch(/@container not style\(--ui-sheet-\w+: *loaded\)/)
  })

  it("resets shadow markup without touching the page", () => {
    adoptIntoPage(foundationCSS)
    const inner = renderShadow(`<p>shadow</p>`, shadowFoundationCSS)
    expect(getComputedStyle(inner).marginBlockStart).toBe("0px")
    expect(getComputedStyle(Fixture.render(`<p>page</p>`)).marginBlockStart).not.toBe("0px")
  })
})

////////////////
// ## The focus ring
////////////////

// Owen, 2026-12-10:  "make this a setting in spell, make 2px the default for spell"
describe("the focus ring", () => {
  it("is 2px wide and hugs the box by default:  it reaches 2px past it", () => {
    adoptIntoPage(foundationCSS)
    const root = document.documentElement
    expect(property(root, "--ui-focus-width")).toBe("2px")
    expect(property(root, "--ui-focus-offset")).toBe("0px")
    expect(property(root, "--ui-focus-reach")).toBe("2px")
  })

  it("draws a focused control's ring at the setting, 2px out", () => {
    adoptIntoPage(foundationCSS)
    const button = renderShadow<HTMLButtonElement>(`<button>Go</button>`, shadowFoundationCSS)
    button.focus({ focusVisible: true } as FocusOptions)
    expect(getComputedStyle(button)).toMatchObject({ outlineWidth: "2px", outlineOffset: "0px" })
  })

  it("follows a theme's width and offset, and its reach is a plain length a clip margin takes", () => {
    adoptIntoPage([...foundationCSS, "@layer ui.theme { :root { --ui-focus-width: 3px; --ui-focus-offset: 2px } }"])
    expect(property(document.documentElement, "--ui-focus-reach")).toBe("5px")
    const inner = renderShadow(`<div style="overflow: clip; overflow-clip-margin: var(--ui-focus-reach)"></div>`, [])
    expect(getComputedStyle(inner).overflowClipMargin).toBe("5px")
    const button = renderShadow<HTMLButtonElement>(`<button>Go</button>`, shadowFoundationCSS)
    button.focus({ focusVisible: true } as FocusOptions)
    expect(getComputedStyle(button)).toMatchObject({ outlineWidth: "3px", outlineOffset: "2px" })
  })

  it("reaches the default's 2px where the page never loaded the tokens", () => {
    const inner = renderShadow(`<b></b>`, [...shadowFoundationCSS, ...fallbackCSS])
    expect(property(inner, "--ui-focus-reach")).toBe("2px")
  })
})

////////////////
// ## Schemes and themes
////////////////

describe("colors.css schemes", () => {
  it("flips tokens in a .ui-dark subtree, in the page and in shadow roots", () => {
    adoptIntoPage(RAW_FOUNDATION)
    expectSchemes(RAW_SHADOW_FOUNDATION)
  })

  it("inverts relative to the parent scheme with .ui-invert", () => {
    adoptIntoPage(RAW_FOUNDATION)
    const light = Fixture.render(`<div class="ui-light"><span class="ui-invert"></span></div>`)
    const dark = Fixture.render(`<div class="ui-dark"><span class="ui-invert"></span></div>`)
    expect(getComputedStyle(light.firstElementChild!).colorScheme).toBe("dark")
    expect(getComputedStyle(dark.firstElementChild!).colorScheme).toBe("light")
  })

  // Needs `css.lightningcss.targets` set to modern browsers in the Vite / Vitest configs -- see `index.ts`.
  it.skipIf(LIGHT_DARK_LOWERED)("keeps light-dark() in the barrel's sheets (modern lightningcss targets)", () => {
    adoptIntoPage(foundationCSS)
    expectSchemes(shadowFoundationCSS)
  })
})

describe("pageCSS / classic.css / dark.css", () => {
  it("styles headings under .ui-typography only", () => {
    adoptIntoPage(pageCSS)
    const page = Fixture.render(`<div class="ui-typography"><h1>Title</h1></div>`)
    expect(getComputedStyle(page.firstElementChild!).fontSize).toBe("32px")
    expect(getComputedStyle(Fixture.render(`<h1>Plain</h1>`)).fontFamily).not.toContain("system-ui")
  })

  it("restores Fomantic's base size and palette with the classic theme", () => {
    adoptIntoPage([...foundationCSS, classicThemeCSS])
    expect(property(document.documentElement, "--ui-font-size")).toBe("14px")
    const red = Fixture.render(`<span class="ui-light" style="color: var(--ui-red)"></span>`)
    const classic = Fixture.render(`<span style="color: oklch(0.577 0.213 27.2)"></span>`)
    expect(getComputedStyle(red).color).toBe(getComputedStyle(classic).color)
  })

  it("forces the dark scheme with the dark theme", () => {
    adoptIntoPage([...foundationCSS, darkThemeCSS])
    expect(getComputedStyle(document.documentElement).colorScheme).toBe("dark")
    expect(property(document.documentElement, "--ui-scheme")).toBe("dark")
  })
})

////////////////
// ## The source files
////////////////

describe("src/styles/*.css", () => {
  it("never uses rem", () => {
    for (const [path, css] of Object.entries(RAW_SHEETS)) {
      expect(withoutComments(css), path).not.toMatch(/\d(\.\d+)?rem\b/)
    }
  })

  it("keeps the generated sheets current (run `yarn gen:styles`)", () => {
    for (const [name, css] of Object.entries(new StyleGenerator().sheets())) {
      expect(squash(RAW_SHEETS[`./${name}`] ?? ""), name).toBe(squash(css))
    }
  })

  // every step is a whole pixel where it's used:  a hairline rounded up, the rest to the 4px grid
  it("rounds every spacing step to whole pixels", () => {
    const steps = [...withoutComments(tokensRaw).matchAll(/--ui-space-([\w-]+):\s*([^;]+);/g)]
    expect(steps.length).toBeGreaterThan(5)
    for (const [, name, value] of steps) expect(value, name).toMatch(/^round\((up, [\d.]+em, 1px|[\d.]+em, var\(--ui-grid\))\)$/)
    expect(tokensRaw).toContain("--ui-space-3xs: round(up, 0.125em, 1px);")
  })

  it("keeps the shared sheets' class words current (run `yarn gen:styles`;  solid-2-final P4)", () => {
    expect(SHEET_WORDS).toEqual(new StyleGenerator().sheetWords())
  })

  // a registered colour resolves `light-dark()` where it's DECLARED (`:root`), freezing the page's scheme
  it("registers no token whose value holds light-dark()", () => {
    const sheet = toSheets([colorsRaw])[0]!
    const registered = new Set(styleRules(sheet.cssRules, CSSPropertyRule).map((rule) => rule.name))
    expect(registered.size).toBeGreaterThan(10)
    for (const rule of styleRules(sheet.cssRules)) {
      for (const name of rule.style) {
        if (registered.has(name)) expect(rule.style.getPropertyValue(name), name).not.toContain("light-dark(")
      }
    }
  })

  it("covers every runtime animation name", () => {
    for (const name of AnimationNames) {
      const directions = STATIC_ANIMATIONS.has(name) ? ["static"] : ["in", "out"]
      for (const direction of directions) expect(animationsRaw).toContain(`[data-ui-animation="${name} ${direction}"]`)
    }
  })

  it("matches media.css to the breakpoint vocabulary", () => {
    for (const name of ["tablet", "computer", "largeMonitor", "widescreen"] as const) {
      expect(mediaRaw).toContain(`${breakpoints[name]}px`)
    }
  })

  it(`fits the foundation in ${FOUNDATION_GZIP_BUDGET / 1024} KB gzipped`, async () => {
    // `?raw` + `minify()` ~== a production build with modern targets (the dev `?inline` text isn't minified)
    const names = [
      "layers",
      "reset",
      "tokens",
      "colors",
      "colors.shared",
      "sizes",
      "sizes.shared",
      "animations",
      "utilities"
    ]
    const text = names.map((name) => minify(RAW_SHEETS[`./${name}.css`] ?? "")).join("")
    expect(text.length).toBeGreaterThan(10_000)
    expect(await gzipSize(text)).toBeLessThanOrEqual(FOUNDATION_GZIP_BUDGET)
  })
})

////////////////
// ## Helpers
////////////////

/** Attention animations run `static`;  the rest `in` / `out`. */
const STATIC_ANIMATIONS = new Set<string>(UIT.AttentionAnimations)

/** A `.ui-dark` subtree gets `onDark` hues, in light DOM and through a shadow root. */
function expectSchemes(shadowSheets: readonly string[]) {
  const light = Fixture.render(`<span class="ui-light" style="color: var(--ui-red)"></span>`)
  const dark = Fixture.render(`<div class="ui-dark"><span style="color: var(--ui-red)"></span></div>`)
  const onDark = Fixture.render(`<span style="color: var(--ui-red-on-dark)"></span>`)
  expect(getComputedStyle(dark.firstElementChild!).color).toBe(getComputedStyle(onDark).color)
  expect(getComputedStyle(light).color).not.toBe(getComputedStyle(onDark).color)
  const inner = renderShadow(`<b class="ui red" style="color: var(--ui-color)"></b>`, shadowSheets, `class="ui-dark"`)
  expect(getComputedStyle(inner).color).toBe(getComputedStyle(onDark).color)
}

/**
 * Adopt `css` into the document for the current test.
 * - SIDE EFFECT:  appended to `document.adoptedStyleSheets`, removed when the test finishes.
 */
function adoptIntoPage(css: readonly string[]) {
  const sheets = toSheets(css)
  document.adoptedStyleSheets = [...document.adoptedStyleSheets, ...sheets]
  onTestFinished(() => {
    document.adoptedStyleSheets = document.adoptedStyleSheets.filter((sheet) => !sheets.includes(sheet))
  })
}

/**
 * Render `html` into the shadow root of a fresh host that adopts `css`;  return the shadow's first element.
 * - `hostAttributes` go on the host, e.g. a class or an inline token override.
 */
function renderShadow<T extends HTMLElement = HTMLElement>(
  html: string,
  css: readonly string[],
  hostAttributes = ""
): T {
  const host = Fixture.render(`<section ${hostAttributes}></section>`)
  const root = host.attachShadow({ mode: "open" })
  root.adoptedStyleSheets = toSheets(css)
  root.innerHTML = html
  return root.firstElementChild as T
}

/** Constructable sheets from CSS text. */
function toSheets(css: readonly string[]): CSSStyleSheet[] {
  return css.map((text) => {
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(text)
    return sheet
  })
}

/** Computed value of custom property `name` on `element`. */
function property(element: Element, name: string): string {
  return getComputedStyle(element).getPropertyValue(name).trim()
}

/** Every rule of type `Type` in `rules`, inside `@layer` / `@media` / `@container` blocks too. */
function styleRules<T extends CSSRule = CSSStyleRule>(
  rules: CSSRuleList,
  Type: abstract new (...args: never[]) => T = CSSStyleRule as never
): T[] {
  const found: T[] = []
  for (const rule of rules) {
    if (rule instanceof Type) found.push(rule)
    if (rule instanceof CSSGroupingRule) found.push(...styleRules(rule.cssRules, Type))
  }
  return found
}

/** `css` without comments. */
function withoutComments(css: string): string {
  return css.replace(/\/\*[\s\S]*?\*\//g, "")
}

/** `css` without comments or any whitespace:  compares sheets regardless of formatting. */
function squash(css: string): string {
  return withoutComments(css).replace(/\s+/g, "")
}

/**
 * Rough CSS minifier, for SIZE measurement only (the output isn't valid CSS in every case):
 * comments, whitespace and leading zeros out, like Lightning CSS's `minify`.
 */
function minify(css: string): string {
  return withoutComments(css)
    .replace(/\s+/g, " ")
    .replace(/\s*([{}:;,>()])\s*/g, "$1")
    .replace(/;}/g, "}")
    .replace(/([^\d.])0\.(\d)/g, "$1.$2")
    .trim()
}

/** Gzipped byte size of `text`, via the browser's `CompressionStream`. */
async function gzipSize(text: string): Promise<number> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("gzip"))
  return (await new Response(stream).arrayBuffer()).byteLength
}
