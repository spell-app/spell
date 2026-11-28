/**
 * Overview cards that open their page in a dialog, the card flipping over as it grows into it (epic `docs` P7).
 * - A card opts in by naming its page and saying so:  `<ui-card link="things.html" data-opens="dialog">`.
 *   - Without this script, or with a modifier key held (⌘-click, a middle click), it's a plain link to that page.
 * - ONE dialog for the page, `<ui-modal class="spell-card-dialog">`, its `<ui-include>` showing the page's
 *   `.spell-things` part (`selector`), so the page reads on its own as a guide too.
 * - The flip is the browser's own view transition:  the card and the dialog's box share one name
 *   (`spell-card-flip`) for a moment, and `overview.css` turns the swap round in 3D.
 *   - Closing (its ✕, Escape, a click on the dimmer) runs it backwards into the same card.
 *   - Reduced motion, or a browser without view transitions:  the page fades into the dialog, no turn.
 * - Plain DOM, no imports:  a module script beside the overview.
 *   - On the docs site it attaches itself to the page as it loads.
 *   - The editor's Guides page shows the overview inside the app:  it imports this module and calls `attach()` with
 *     the guide's box, each time it draws the guide (`<GuideBody>`, `attachGuideScripts()`).
 */

/** The name the card and the dialog's box share while one turns into the other. */
const FLIP_NAME = "spell-card-flip"

/** A card that opens its page in the dialog. */
const CARD = "ui-card[data-opens=dialog]"

/** How many times to look (10ms apart) for the dialog to open or close before taking the new picture anyway. */
const MAX_TRIES = 30

/** The dialogs already attached:  `attach()` twice on one does nothing more. */
const attached = new WeakSet()

attach(document)

/**
 * Make the cards in `root` (a page, or the box the app shows a guide in) open their page in `root`'s card dialog.
 * - `root`'s first `ui-modal.spell-card-dialog`;  none, it does nothing
 * - once per dialog;  its card clicks are heard on `root` while the dialog is on the page
 */
export function attach(root) {
  const dialog = root.querySelector("ui-modal.spell-card-dialog")
  if (!dialog || attached.has(dialog)) return
  attached.add(dialog)

  /** The card the dialog was opened from:  closing turns back into it. */
  let openedFrom

  /** The page the dialog's include has loaded, so opening it again waits for nothing. */
  let loadedPage

  root.addEventListener("click", onCardClick, true)
  dialog.addEventListener("ui-closing", onClosing)
  dialog.querySelector("ui-include")?.addEventListener("ui-loaded", (event) => {
    loadedPage = event.currentTarget.getAttribute("source")
  })

  ////////////////
  // ## Opening
  ////////////////

  /** A plain click on a card that opens a dialog:  the dialog instead of following the link. */
  function onCardClick(event) {
    if (!dialog.isConnected) return
    if (event.defaultPrevented || event.button !== 0) return
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const card = event.composedPath().find((target) => target instanceof Element && target.matches(CARD))
    if (!card || !root.contains(card)) return
    event.preventDefault()
    void open(card).catch((error) => console.error("card-dialogs:  couldn't open the card's page", error))
  }

  /** Show `card`'s page in the dialog, the card flipping into it. */
  async function open(card) {
    const page = card.getAttribute("link")
    const include = dialog.querySelector("ui-include")
    dialog.setAttribute("heading", card.querySelector("ui-header")?.textContent.trim() ?? "")
    if (loadedPage !== page) {
      const loaded = new Promise((resolve) => include.addEventListener("ui-loaded", resolve, { once: true }))
      include.setAttribute("source", page)
      await loaded
    }
    openedFrom = card
    await flip({ from: card, to: dialog, change: () => setShown(true) })
  }

  /**
   * The page in the dialog takes the focus, not its first button:  the dialog put it on a code sample's Copy.
   * - Before the flip's new picture is taken, so the picture shows no focus ring.
   */
  function focusPage() {
    dialog.querySelector(".spell-things")?.focus({ preventScroll: true })
  }

  ////////////////
  // ## Closing
  ////////////////

  /** The dialog closing the person's way:  held, then turned back into its card. */
  function onClosing(event) {
    if (!openedFrom || !document.startViewTransition) return
    event.preventDefault()
    const card = openedFrom
    openedFrom = undefined
    void flip({ from: dialog, to: card, change: () => setShown(false) })
      .catch((error) => {
        console.error("card-dialogs:  couldn't close the dialog", error)
        setShown(false)
      })
      // back on the card it came from, as a dialog closed the browser's way would
      .finally(() => card.focus({ preventScroll: true }))
  }

  ////////////////
  // ## The flip
  ////////////////

  /**
   * Turn `from` into `to` while `change()` swaps them on the page:  the browser's view transition, `from` and `to`
   * sharing `FLIP_NAME` before and after.
   * - The dialog takes the name through its class (`spell-flipping`):  its box is in its shadow root.
   * - Reduced motion:  no shared name, so the whole page just fades across.
   */
  async function flip({ from, to, change }) {
    if (!document.startViewTransition) {
      change()
      if (to === dialog) await whenDialogIs(true).then(focusPage)
      return
    }
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches
    if (!still) nameFor(from, true)
    const transition = document.startViewTransition(async () => {
      nameFor(from, false)
      change()
      await whenDialogIs(to === dialog)
      if (to === dialog) focusPage()
      if (!still) nameFor(to, true)
    })
    try {
      await transition.finished
    } finally {
      nameFor(to, false)
    }
  }

  /** Give `element` the flip's name, or take it away. */
  function nameFor(element, named) {
    if (element === dialog) dialog.classList.toggle("spell-flipping", named)
    else element.style.viewTransitionName = named ? FLIP_NAME : ""
  }

  /** Show or hide the dialog:  its property once its family has loaded, else the attribute that holds it. */
  function setShown(shown) {
    if ("visible" in dialog) dialog.visible = shown
    else dialog.toggleAttribute("hidden", !shown)
  }

  /**
   * Once the dialog's box is open (or closed), a few tries at most:  the new picture is taken right after.
   * - Timers, never `requestAnimationFrame()`:  the page doesn't paint while a view transition waits for its change,
   *   so a frame never comes and the browser gives up on the transition.
   */
  async function whenDialogIs(open) {
    for (let tries = 0; tries < MAX_TRIES; tries++) {
      if (!!dialog.shadowRoot?.querySelector("dialog")?.open === open) return
      await new Promise((resolve) => setTimeout(resolve, 10))
    }
  }
}
