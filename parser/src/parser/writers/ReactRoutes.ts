import { camelCase } from "spell/util"

/**
 * A page's key in the app's routes object, under its side menu section's:  `work.ticketScreen` for the page
 * `TicketScreen` in the section `Work`.
 * - What the shell patch adds for a new page (`ReactShellPatch.routes()`), and what a link to it reads
 *   (`ReactWriter`, `OutputProfile.routing`):  one rule, so the two agree.
 */
export function routeKeyOf(section: string, page: string): string {
  return `${sectionKeyOf(section)}.${page.charAt(0).toLowerCase()}${page.slice(1)}`
}

/** A side menu section's key in the routes object:  `Public Servers` => `publicServers`. */
export function sectionKeyOf(section: string): string {
  return camelCase(slugOf(section))
}

/** `title` as a piece of an address:  `Public Servers` => `public-servers`, `JSONPlaceholder` => `jsonplaceholder`. */
export function slugOf(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}
