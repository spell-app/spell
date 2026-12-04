/****************
 * ### `followAsLink()`
 * Follow a link from code as a plain click on an `<a>` would be:  ONE way to follow a link that isn't an `<a>` itself.
 * - A Spell site that shows its pages itself takes it, as it takes any click on a link (spell-parser's
 *   `SiteBase.followLink()`), so a running site never leaves its page;  elsewhere the browser loads it.
 * - Who follows with it:  an element's shared `link` (`UIComponent.followLink()`), a docs search's pick on Enter
 *   (Spell UI's `UIDocsSearch`).
 ****************/

/**
 * Follow `href` from `host`, in `target` if there is one (`_blank`, a window's name), as a click on a link would be.
 * - A hidden `<a>` copy, put in `host`'s shadow root (else in `host` itself), clicked and taken out again.
 *   - Its click is composed and bubbles, so it climbs out of the shadow root through every ancestor, and a site's
 *     frame sees it, as it sees a click on the element's own links;  a host drawn `display: contents` changes nothing.
 *   - An `<a>` is a control (`OwnControls`):  the host's own link, a row's `onClick` up the page, let it pass.
 * - A `target` (not `_self`) is the browser's to open:  a site leaves such a link alone.
 *   - Called from a person's click, the browser opens it as it opens their click on a link:  no popup blocker.
 * - SIDE EFFECT:  shows another page, leaves this one, or opens a tab or window.
 */
export function followAsLink(host: HTMLElement, href: string, target?: string): void {
  const copy = host.ownerDocument.createElement("a")
  copy.setAttribute("href", href)
  if (target && target !== "_self") copy.setAttribute("target", target)
  copy.hidden = true
  ;(host.shadowRoot ?? host).append(copy)
  try {
    copy.click()
  } finally {
    copy.remove()
  }
}
