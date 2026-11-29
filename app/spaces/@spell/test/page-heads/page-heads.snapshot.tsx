import { core, Page, Site, drawn } from "@spell/core"
import { E, SpellElement } from "@spell/elements"

// A site whose pages say what their head shows (epic `solid-2-final` Q37):  its title, its summary and its picture,
// on the site (every page's) and on a page (its own).  Frozen:  `spell site write`'s test writes it out.

export class HomePage extends Page {
  static elementTag = core.defineElement(this, "test-project")

  get pageTitle(): string {
    return "Welcome"
  }

  @drawn draw() {
    return <ui-header size="large">Welcome</ui-header>
  }
}

/**
 * `<test-project-home-page>`:  a home page, drawn in its own element, e.g. by `draw the home page`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its home page's properties;  its methods call its home page's.
 * - What every view's element does, e.g. drawing its home page, is `SpellElement`'s.
 */
export class HomePageElement extends SpellElement<HomePage> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-home-page", "home page", [])
}
core.useElement(HomePage, HomePageElement)
export const homePage = new HomePage()

export class AboutPage extends Page {
  static elementTag = core.defineElement(this, "test-project")

  get pageSummary(): string {
    return "Who made it, and why"
  }

  @drawn draw() {
    return <ui-header size="large">About</ui-header>
  }
}

/**
 * `<test-project-about-page>`:  an about page, drawn in its own element, e.g. by `draw the about page`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its about page's properties;  its methods call its about page's.
 * - What every view's element does, e.g. drawing its about page, is `SpellElement`'s.
 */
export class AboutPageElement extends SpellElement<AboutPage> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-about-page", "about page", [])
}
core.useElement(AboutPage, AboutPageElement)
export const aboutPage = new AboutPage()

export class HeadSite extends Site {
  static elementTag = core.defineElement(this, "test-project")
  static pages = [{
    name: "home page",
    page: "HomePage",
    address: "/",
    title: "Home"
  }, {
    name: "about page",
    page: "AboutPage",
    address: "/about",
    title: "About"
  }]

  get pageTitle(): string {
    return "Head Site"
  }

  get pageSummary(): string {
    return "Two pages, each saying what its head shows"
  }

  get pagePicture(): string {
    return "pictures/site.png"
  }
}

/**
 * `<test-project-head-site>`:  a head site, drawn in its own element, e.g. by `draw the head site`.
 * - The page defines its tag with this class:  `core.useElement()`, below.
 * - Its attributes are its head site's properties;  its methods call its head site's.
 * - What every view's element does, e.g. drawing its head site, is `SpellElement`'s.
 */
export class HeadSiteElement extends SpellElement<HeadSite> {
  @E.proto static vocabulary = SpellElement.vocabularyFor("test-project-head-site", "head site", [])
}
core.useElement(HeadSite, HeadSiteElement)
export const headSite = new HeadSite()
// -----------
if (!core.isCarryingOver) headSite.start()

// each view type's tag, for the JSX
declare module "@solidjs/web/types/jsx.js" {
  namespace JSX {
    interface IntrinsicElements {
      /** `HomePageElement` */
      "test-project-home-page": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `AboutPageElement` */
      "test-project-about-page": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
      /** `HeadSiteElement` */
      "test-project-head-site": HTMLAttributes<HTMLElement> & { [attribute: string]: unknown }
    }
  }
}
