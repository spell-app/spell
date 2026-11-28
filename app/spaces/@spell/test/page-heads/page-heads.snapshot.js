import { core, Page, Site, h } from "@spell/core"

// A site whose pages say what their head shows (epic `solid-2-final` Q37):  its title, its summary and its picture,
// on the site (every page's) and on a page (its own).  Frozen:  `spell site write`'s test writes it out.

export class HomePage extends Page {
  static elementTag = core.defineElement(this, "test-project")

  get pageTitle() {
    return "Welcome"
  }

  draw() {
    return h("ui-header", { size: "large" }, "Welcome")
  }
}
export const homePage = new HomePage()

export class AboutPage extends Page {
  static elementTag = core.defineElement(this, "test-project")

  get pageSummary() {
    return "Who made it, and why"
  }

  draw() {
    return h("ui-header", { size: "large" }, "About")
  }
}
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

  get pageTitle() {
    return "Head Site"
  }

  get pageSummary() {
    return "Two pages, each saying what its head shows"
  }

  get pagePicture() {
    return "pictures/site.png"
  }
}
export const headSite = new HeadSite()
// -----------
if (!core.isCarryingOver) headSite.start()
