/**
 * Comments on docs pages and epic pages, on the page server:  a ROUTE MODULE (`spell/server/page`'s `RouteModule`),
 * listed in the repo root's `package.json` `"pageServer": { "routes": [...] }` (epic `airplane`, P11).
 * - A COMMENT:  what Owen writes on one block of a page, from the bullhorn beside it, or on text he selected there.
 *   - selected text:  ⌘ I, or the floating bullhorn
 *   - the page's side:  `_assets/spell-doc-runtime.js`, "Comments"
 *   - no Claude needed, so it works on a plane
 *   - its shape and every change to it:  `CommentList` (`spell/epic/tool/CommentList`)
 * - Where it's kept (`inboxOf()`):
 *   - a docs page's:  its own inbox file, `<page>.inbox.json5` beside it (`GuideInbox`);
 *     its Send hands them to the session of the epic the page belongs to (below);
 *     a page no epic owns:  to the standing epic `feedback`'s (epic `epic-engine` T9), which takes them into a phase
 *     per page (`epic comments gather`)
 *   - an epic page's:  the epic's review inbox, `<name>.inbox.json5`, under `comments` (`ReviewInbox`);
 *     Claude answers them as a revisit's note (`/epic review`, `/airplane land`)
 *   - a SAGA page's (`sagas/<id>/<id>.saga.html`, epic `epic-workflow` P15):  the same, in its own inbox,
 *     `<id>.inbox.json5`;  its Send is `<epic-page>`'s, for the session running `/epic review SAGA:/<id>`
 *   - both git-ignored in the epic repo:  waiting work, per machine, never the record
 *   - EXCEPT the comments themselves (epic `epic-friend` P9):  one file per person beside the inbox,
 *     `<page>.comments.<person>.json5`, committed and synced with the plans (`SharedComments`), so everyone sees every
 *     thread;  each person's Send hands their own agent only their own threads (`CommentList.ownWaiting`)
 *   - only a comment's writer edits, deletes or clears it (409 for anyone else);  anyone replies, closes, reopens
 * - `GET /api/docs/comments?page=<path>` -- the page's comments, every status:
 *   `{ page, takesComments, comments, send? }`
 *   - the runtime asks as the page loads, and draws the bullhorns only when `takesComments`:
 *     a server without this module, `file://`, or a page that takes none shows none
 *   - each comment with its thread (`replies`, `done`) and whose `turn` it is (`ThreadFacts.turnOf()`)
 *   - `working` while Claude thinks about it (`epic comments working`):  the thread's "Claude: thinking…" stub
 *   - `send`, for the page header's Send (epic `epic-workflow` P13):
 *     `{ epic, owned, wakes, listening, sent, unsent, waiting }` (`PageSend`)
 *     - on a docs page only:  an epic page's Send is the review inbox's (`reviewRoutes.ts`)
 *     - `epic`:  the epic the page belongs to (`SeeAlso.ownerOf()`), else the standing `feedback` (`owned: false`,
 *       epic `epic-engine` T9)
 *     - `wakes`:  a Send with nobody listening wakes that epic:  always for an owned page;  for `feedback`, once its
 *       epic page is made
 *     - `listening`:  the session listening to that epic's review inbox (`ReviewInbox.liveListener()`), else `null`
 *     - `sent`:  Owen's last Send on the page
 *     - `unsent`:  the ids of the comments a Send would hand over
 *     - `waiting`:  every comment waiting for Claude, sent or not
 * - `POST /api/docs/comments/send` `{ page }` -- a docs page's SEND (P13):  every comment waiting so far is sent
 *   (`GuideInbox.markSent()`), and the epic's `epic inbox wait <epic>` takes them
 *   - nobody listening to the page's epic:  it WAKES that epic, as an epic page's Send does (P16,
 *     `ReviewStart.wakeFor()`);  a page no epic owns wakes `feedback` (epic `epic-engine` T9), once it's made
 *   - answers `{ ok, comments, send, wake }`;  `wake`:  what waking did, else `null`
 *   - an epic page:  400 (its Send is `/api/epics/review/send`)
 * - `POST /api/docs/comments` `{ page, action, ... }` -- change one comment;  answers `{ ok, id, comments, send? }`
 *   - ids:  as the inbox keys them, `c1`, `c2` ... (shown `C1`;  an older inbox's `m1` or `cm1` read as `c1`);  an `id` asked may be `C3`, `c3` or `cm3`
 *     (`CommentList.idOf()`)
 *   - `add` `{ anchor, kind, label, excerpt, quote?, offset?, text }`:  a new comment;  answers its `id`
 *     - on an epic page, in an item's, a phase's or an Overview part's text:  presses its Revisit (`revisitFor()`,
 *       epic `epic-engine` I158);  `delete`, `clear` let go of it
 *   - `edit` `{ id, text }`, `delete` `{ id }`:  only while the comment is `new` (else 409)
 *   - `clear` `{ id }`:  gone, whatever its status (`CommentList.clear()`)
 *     - an epic page's LOG says so (`removedCommentLine()`, epic `epic-engine` I514):  Claude had the comment, and
 *       nothing else tells a comment its writer cleared from one that was lost
 *   - `restore` `{ id, comment }`:  a comment deleted or cleared a moment ago, back as the GET gave it
 *     - the page's Undo (`CommentList.restore()`)
 *     - answers its `id`, the same unless a new comment took it meanwhile
 *     - one Claude had (cleared, not deleted):  an epic page's log says it's back
 *   - the THREAD (Owen, 2026-10-10):
 *     - `reply` `{ id, text }`:  Owen's reply, saved as he types (`CommentList.reply()`);
 *       blank empties his pending one
 *     - `resolve` `{ id, how: "good" | "skip" }`:  "that's good" or "skip it" closes the thread
 *     - `reopen` `{ id }`:  open again (Undo, Reopen)
 * - `POST /api/docs/comments/picture` `{ page, png }` -- a PICTURE pasted or dropped in a comment's field (epic
 *   `epic-engine` I267):  `png` a PNG data URL, at most 8 MB (else 413)
 *   - written beside the page, `pictures/<page>-20261114-0102.png` (`TestShots.savePicture()`), never over a file
 *   - answers `{ picture }`, its URL path (`/guides/pictures/x-20261114-0102.png`):  the field puts it in the words,
 *     `![picture](<path>)`, so it goes wherever they go, and a session reads it from the epic folder
 *   - only a page that takes comments (`commentsPage()`)
 * - `page`:  the page's URL path, as served (a worktree's `/worktrees/<w>/...` too).
 *   Which pages take comments (`commentsPage()`):
 *   - any `.html` under `guides/`, `pages/` (the home page, details pages),
 *     `epics/` (epic pages, an epic's own pages) and `sagas/` (saga pages, epic `epic-workflow` P15)
 *   - a component set's pages, at its address (`/components/epics/...`, `/components/app/...`), but not its `__parts/`
 *     - the sets:  whatever the server serves under `/components/<set>/` (`COMPONENTS_PREFIX`, epic `people-and-orgs`
 *       P18):  the sets its checkout's settings name, and Epic UI on the epic server
 *     - kept in `<page>.inbox.json5` beside each, in the set's tracked `docs/` folder,
 *       git-ignored there (the repo's `.gitignore`)
 *   - NOT a split epic page's `parts/` (they're shown inside their doc), nor an epic page's pre-2026-10-04 name
 *   - a details page TOO, questions and `<epic-send>` and all (epic `epic-engine` T79, request r71:  "I want to put
 *     bullhorn comments in that doc"):  its comments go with its answer, by its own Send (`PageSend.byPage`), never a
 *     second Send in its header (r6)
 *   - NOT a choice page, nor another page answered on the page (`<epic-ask>` outside a `details/` folder)
 *   - NOT `templates/`, the parked goal sets in `goals/` (they have thoughts), or the brand pages (`brand/`)
 *   - anything else:  `takesComments: false` to a GET, 403 to a POST;  no such page:  404;  bad input:  400
 * - every write:  under the inbox file's lock (`SRV.FileLock`), atomic;
 *   the page server announces the file's change, and every open copy of the page draws its comments again
 * - every POST needs the page server's token (`x-server-token`) and its own origin (`SRV.Guard`)
 * - Before P11 docs pages took PAGE NOTES, written into the page (`PageNotes.js`):  the ones written still show,
 *   read only, and `epic notes` still answers them
 */
import { existsSync, readFileSync } from "node:fs"
import { basename, join } from "node:path"

import { SRV } from "spell/server"
import { COMPONENTS_PREFIX, type RouteModule } from "spell/server/page"
import { ThreadFacts } from "spell/epic/comments"
import { EpicConfig } from "spell/epic/config/EpicConfig"
import { DataFile } from "spell/epic/data/DataFile"
import {
  CommentList,
  CommentsError,
  type Comment,
  type CommentPlace,
  type IdentifiedComment,
  type Turn
} from "spell/epic/tool/CommentList"
import { GuideInbox } from "spell/epic/tool/GuideInbox"
import { PlanDocFiles, removedCommentLine } from "spell/epic/tool/PlanDocFiles"
import { ReviewInbox } from "spell/epic/tool/ReviewInbox"
import { ReviewStart } from "spell/epic/tool/ReviewStart"
import { SeeAlso } from "spell/epic/tool/SeeAlso"
import { TestShots } from "spell/epic/tool/TestShots"
import { InboxError } from "spell/epic/tool/ReviewInbox"
import { SHOT_MAX_BYTES } from "spell/epic/review/review.types"

import { rowsFile } from "./choicesRoutes"

/** Where the routes live. */
const API = "/api/docs/comments"
const SEND_API = "/api/docs/comments/send"
const PICTURE_API = "/api/docs/comments/picture"

/** Where a comment's pictures go, beside its page. */
const PICTURES = "pictures"

/** Biggest picture body accepted:  8 MB of PNG, as base64, and the rest of the body. */
const MAX_PICTURE_BODY = Math.ceil((SHOT_MAX_BYTES * 4) / 3) + 64 * 1024

/** Biggest body accepted:  a comment is a few paragraphs. */
const MAX_BODY = 64 * 1024

/**
 * A component set's address folder (`components/epics` ...):  their pages take comments too.
 * - any set's, not a list:  `/components/<set>/` is the sets' alone, and a page is only found where the server serves
 *   one (`commentsPage()`);  so spell-app's settings' sets and the epic server's Epic UI alike (epic `epic-engine` P8)
 */
const SET_FOLDERS = `${COMPONENTS_PREFIX.slice(1)}/[^/]+`

/**
 * A page that may take comments, by URL path:  under `guides/`, `pages/`, `epics/` or `sagas/`,
 * or a component set's address, on any checkout's mount.
 */
const COMMENTS_PAGE = new RegExp(
  `^/(?:worktrees/[^/]+/)?(?:guides|pages|epics|sagas|${SET_FOLDERS})/(?:[^/]+/)*[^/]+\\.html$`
)

/**
 * Pages under those that don't:  a split epic page's parts, an epic page's old name (`<name>/<name>.html`),
 * a component set's layout and footer (`__parts/`).
 */
const NO_COMMENTS = /\/parts\/[^/]+\.html$|\/__parts\/[^/]+\.html$|\/epics\/([^/]+)\/\1\.html$/

/**
 * An epic page, by its file:  its comments go in the epic's review inbox.  A saga page too (epic `epic-workflow`
 * P15):  an epic page of kind "saga", its comments in its own review inbox.
 */
const PLAN_DOC = /\.(?:plan|saga)\.html$/

/**
 * Markup of a page answered on the page:  a details page's questions, `<epic-ask>`
 * (before epic `epic-workflow` P12, `.spell-question`:  a page its migration hasn't reached yet).
 */
const ANSWERED_ON_PAGE = /<epic-ask\b|class="spell-question\b/

/**
 * A details page's own Send, `<epic-send>` (`DETAILS_FILE`:  in a `details/` folder;  Epic UI's `<epic-send>` page
 * shows one, and isn't a details page):  its bullhorn comments go with its answer (`PageSend.byPage`).
 * - why (epic `epic-engine` r6):  the comments' Send drawn in the header beside `<epic-send>`, over it, grey with no
 *   bullhorn comments, "nobody is listening" with no `epic inbox wait`:  Owen took it for the page's Send;  so such a
 *   page took no comments, until T79 (r71) sent them with the page's own Send instead
 */
const DETAILS_SEND = /<epic-send\b/

/** A details page's file, in a `details/` folder (`detailsRoutes.ts` `isDetailsPage()`, any depth). */
const DETAILS_FILE = /[/\\]details[/\\][^/\\]+\.html$/

const commentsRoutes: RouteModule = {
  name: "comments",
  setup({ root, router, guard, web }) {
    // every docs page asks, so a page that takes no comments is an answer (`takesComments: false`), not a 403:
    // the browser logs every 4xx in the console, which `check-spell.js` fails on
    router.get(API, (request, reply) => {
      const page = one(request.query.page)
      let file: string
      try {
        file = commentsPage(web.files, page)
      } catch (error) {
        if (!(error instanceof SRV.HttpError) || error.status !== 403) throw error
        return reply.noStore().json({ page, takesComments: false, comments: [] })
      }
      reply
        .noStore()
        .json({ page, takesComments: true, comments: shown(commentsOf(file)), ...sendOf(root, page as string, file) })
    })
    router.post(PICTURE_API, guard.writeCheck, SRV.parseBodies({ limit: MAX_PICTURE_BODY }), async (request, reply) => {
      const { page, png } = (request.body ?? {}) as { page?: unknown; png?: unknown }
      const file = commentsPage(web.files, page)
      let bytes: Buffer
      try {
        bytes = TestShots.pngOf(png)
      } catch (error) {
        throw error instanceof InboxError ? new SRV.HttpError(400, error.message) : error
      }
      if (bytes.length > SHOT_MAX_BYTES)
        throw new SRV.HttpError(413, `a picture is ${SHOT_MAX_BYTES / 1024 / 1024} MB at most`)
      const name = `${PICTURES}/${basename(file, ".html").replace(/\.(?:plan|saga)$/, "")}`
      const saved = await TestShots.savePicture(file, name, bytes)
      reply.json({ picture: (page as string).replace(/[^/]*$/, "") + saved })
    })
    router.post(SEND_API, guard.writeCheck, SRV.parseBodies({ limit: MAX_BODY }), async (request, reply) => {
      const { page } = (request.body ?? {}) as { page?: unknown }
      const file = commentsPage(web.files, page)
      if (PLAN_DOC.test(file))
        throw new SRV.HttpError(400, "an epic page's Send is the review inbox's:  /api/epics/review/send")
      let fresh = false
      await GuideInbox.updateAsync(GuideInbox.fileFor(file), (_comments, inbox) => {
        fresh = inbox.unsentComments.length > 0
        inbox.markSent()
      })
      const { send } = sendOf(root, page as string, file)
      // nobody listening to the page's epic:  wake it, as an epic page's Send does (P16, `ReviewStart.wakeFor()`);
      // a page no epic owns wakes the standing `feedback` (epic `epic-engine` T9)
      const wake =
        send?.wakes && !send.listening
          ? await new ReviewStart(root).wakeFor(planDocOf(root, send.epic), send.epic, { fresh })
          : null
      reply.json({ ok: true, comments: shown(commentsOf(file)), send, wake })
    })
    router.post(API, guard.writeCheck, SRV.parseBodies({ limit: MAX_BODY }), async (request, reply) => {
      const change = toChange(request.body)
      const file = commentsPage(web.files, change.page)
      // before the inbox's lock:  what takes a mark, from the page's list, which reads no body
      const parts = takesAMark(change) && PLAN_DOC.test(file) ? await ReviewInbox.itemIdsOf(file) : new Set<string>()
      // the comment a `clear` takes away, as it was:  the page's log says what went (`logLineFor()`)
      let cleared: Comment | undefined
      const id = await changeComments(
        file,
        (comments) => {
          if (change.action === "clear") cleared = comments.comment(change.id)
          return changeComment(comments, change)
        },
        (inbox, changed) => revisitFor(inbox, change, changed, parts)
      ).catch((error: unknown) => {
        throw error instanceof CommentsError ? new SRV.HttpError(error.status, error.message) : error
      })
      reply.json({ ok: true, id, comments: shown(commentsOf(file)), ...sendOf(root, change.page as string, file) })
      // after the answer:  the comment is gone already, and the page's own lock may be held a while
      const line = PLAN_DOC.test(file) ? logLineFor(change, id, cleared) : undefined
      if (line) await logOnPage(root, file, line)
    })
  }
}

export default commentsRoutes

/**
 * A docs page's Send, as the page header draws it (`PageSend`):  `{ send }`;  an epic page's:  `{}` (its own Send is
 * `<epic-page>`'s, on the review inbox).
 * - `root`:  the server's checkout:  its repo's epic folder's `epics/` (`EpicConfig.contentOf()`) says who owns
 *   the page
 * - `page`:  the page's URL path (`/worktrees/<w>/guides/x.html` too);  `file`:  its file
 */
export function sendOf(root: string, page: string, file: string): { send?: PageSend } {
  if (PLAN_DOC.test(file)) return {}
  const owners = new SeeAlso(root)
  const path = page.replace(/^\/(?:worktrees\/[^/]+\/)?/, "")
  const epic = owners.epicFor(path)
  const owned = !!owners.ownerOf(path)
  const inbox = GuideInbox.read(GuideInbox.fileFor(file))
  const review = ReviewInbox.read(ReviewInbox.pathFor(planDocOf(root, epic)))
  return {
    send: {
      epic,
      owned,
      byPage: isSentByPage(file),
      wakes: owned || existsSync(planDocOf(root, epic)),
      listening: review.liveListener()?.session ?? null,
      sent: inbox.sent,
      unsent: inbox.unsentComments.map((comment) => comment.id),
      waiting: inbox.commentList.ownWaiting.map((comment) => comment.id)
    }
  }
}

/**
 * A docs page's Send, for its page header (epic `epic-workflow` P13).
 * - `epic`:  the epic its comments go to:  the one it belongs to (`SeeAlso.ownerOf()`), else the standing `feedback`
 *   (`SeeAlso.epicFor()`, epic `epic-engine` T9)
 * - `owned`:  an epic owns it (`false`:  `feedback`'s, the inbox for every page no epic owns)
 * - `byPage`:  a details page with its own Send, `<epic-send>` (epic `epic-engine` T79):  its comments go with its
 *   answer (`detailsRoutes.ts`), so the runtime draws no Send of theirs, and tells the page's answer how many wait
 * - `wakes`:  a Send while nobody listens wakes `epic`'s session (`ReviewStart.wakeFor()`):  an owned page's always;
 *   `feedback`'s once its epic page is there (else its comments wait for `/airplane land`'s sweep, which makes it)
 * - `listening`:  the session listening to that epic's review inbox, else `null`
 * - `sent`:  Owen's last Send on the page, ISO, else `null`
 * - `unsent`:  the ids of the comments a Send would hand over
 * - `waiting`:  the ids of every comment waiting for this person's agent, sent or not (`CommentList.ownWaiting`)
 */
export type PageSend = {
  epic: string
  owned: boolean
  byPage: boolean
  wakes: boolean
  listening: string | null
  sent: string | null
  unsent: string[]
  waiting: string[]
}

/** Is the page at `file` a details page sent by its own `<epic-send>`, its comments with its answer (T79)? */
export function isSentByPage(file: string): boolean {
  return DETAILS_FILE.test(file) && DETAILS_SEND.test(readFileSync(file, "utf8"))
}

/**
 * Hand a details page's bullhorn comments over WITH its answer (epic `epic-engine` T79, r71):  the comments waiting
 * for a Send are marked sent, as the comments' own Send does, and returned for the answer's file (`detailsRoutes.ts`),
 * so the session reading the answer (`epic ask wait`) reads them too.
 * - nobody waiting on the page (`listening`, its `epic ask wait`), and an epic owns it:  that epic is woken, as the
 *   comments' Send wakes it (`ReviewStart.wakeFor()`), its `epic inbox wait` handing them over;  a scratch details
 *   page (`pages/details/`, no epic) wakes nobody:  its next `ask wait` or `ask answer` reads them
 * - none waiting:  `[]`, nothing written
 * - SIDE EFFECT:  writes the page's comments file (`<page>.inbox.json5`);  may wake the owning epic
 */
export async function handOverComments(
  root: string,
  page: string,
  file: string,
  { listening }: { listening: boolean }
): Promise<PageComment[]> {
  let handed: PageComment[] = []
  await GuideInbox.updateAsync(GuideInbox.fileFor(file), (_comments, inbox) => {
    handed = inbox.unsentComments.map(pageCommentOf)
    if (handed.length) inbox.markSent()
  })
  if (!handed.length || listening) return handed
  const { send } = sendOf(root, page, file)
  if (send?.owned && !send.listening)
    await new ReviewStart(root).wakeFor(planDocOf(root, send.epic), send.epic, { fresh: true })
  return handed
}

/** `comment` as a details page's answer keeps it:  its id as people see it, what it's on, the person's latest words. */
function pageCommentOf(comment: IdentifiedComment): PageComment {
  const words = ThreadFacts.lastPersonReply(comment)?.text ?? comment.text
  const on = comment.quote || comment.label || comment.excerpt || ThreadFacts.kindName(comment.kind)
  return { id: ThreadFacts.label(comment.id), on: on.replace(/\s+/g, " ").trim().slice(0, 80), text: words ?? "" }
}

/**
 * A bullhorn comment sent with a details page's answer (T79):  `C3`, what it's on (the quoted words, else its section's
 * title, else its block's first words), and the person's latest words on its thread.
 */
export type PageComment = { id: string; on: string; text: string }

/** Epic `epic`'s epic page, in checkout `root`'s repo's epic folder (there or not). */
function planDocOf(root: string, epic: string): string {
  return join(EpicConfig.contentOf(root), "epics", epic, `${epic}.plan.html`)
}

/** `comments` as the page gets them:  each with whose `turn` it is on its thread. */
function shown(comments: CommentList): (IdentifiedComment & { turn: Turn })[] {
  return comments.all.map((comment) => ({ ...comment, turn: ThreadFacts.turnOf(comment) }))
}

/**
 * The file of page `page` (a URL path) through the server's mounts, when it takes comments.
 * - 400:  not a path;  404:  no such page;
 *   403:  outside a mount, or a page that takes no comments (this module's header says which)
 */
export function commentsPage(files: SRV.StaticHandler, page: unknown): string {
  if (typeof page !== "string" || !page.startsWith("/")) throw new SRV.HttpError(400, "no page")
  if (!COMMENTS_PAGE.test(page) || NO_COMMENTS.test(page)) throw new SRV.HttpError(403, `no comments on ${page}`)
  const resolved = files.resolve(page)
  if (!resolved) throw new SRV.HttpError(403, `not served here:  ${page}`)
  if ("redirect" in resolved) throw new SRV.HttpError(400, `a folder, not a page:  ${page}`)
  if ("status" in resolved) throw new SRV.HttpError(resolved.status, resolved.message)
  // an epic or saga page is never answered on the page, whatever its prose names:  `epic-workflow`'s item titles name
  // `<epic-ask>`, and it took no comments (epic `epic-workflow` P25)
  if (PLAN_DOC.test(resolved.file)) return resolved.file
  // a details page takes them, its questions and `<epic-send>` too (T79):  they go with its answer
  if (DataFile.exists(rowsFile(resolved.file)))
    throw new SRV.HttpError(403, `${page} is a choice page, answered on the page, not with comments`)
  if (!DETAILS_FILE.test(resolved.file) && ANSWERED_ON_PAGE.test(readFileSync(resolved.file, "utf8")))
    throw new SRV.HttpError(403, `${page} is answered on the page, not with comments`)
  return resolved.file
}

/** The comments of the page at `file`, as its inbox holds them now (read without the lock). */
export function commentsOf(file: string): CommentList {
  return PLAN_DOC.test(file)
    ? ReviewInbox.read(ReviewInbox.pathFor(file)).commentList
    : GuideInbox.read(GuideInbox.fileFor(file)).commentList
}

/**
 * Change the comments of the page at `file` with `change`, in its inbox, under the inbox's lock;
 * resolves to what `change` returned.
 * - `then`:  an epic page's only, under the same lock:  what the change does to the inbox's marks (`revisitFor()`)
 * - SIDE EFFECT:  writes the inbox file
 */
export async function changeComments<T>(
  file: string,
  change: (comments: CommentList) => T,
  then?: (inbox: ReviewInbox, result: T) => void
): Promise<T> {
  if (!PLAN_DOC.test(file)) return GuideInbox.updateAsync(GuideInbox.fileFor(file), change)
  let result: T | undefined
  await ReviewInbox.updateAsync(ReviewInbox.pathFor(file), (inbox) => {
    result = change(inbox.commentList)
    then?.(inbox, result)
  })
  return result as T
}

/**
 * What a comment's change does to the epic page's marks (epic `epic-engine` I158):
 * - a new comment, or one put back (Undo), in the text of an item, a phase or an Overview part presses its Revisit
 *   (`ReviewInbox.noteComment()`);  on a part already approved, the approve carries it, to fold in (I163)
 * - one deleted or cleared leaves every revisit or approve naming it (`ReviewInbox.dropComment()`)
 * - `id`:  the comment's, as the file keys it;  `parts`:  what takes a mark on the epic page (`itemIdsOf()`), when `takesAMark()`
 * - here, not in each element:  the docs runtime writes comments through this route, so the review client never sees
 *   one saved;  the page's review inbox follows the file's change, and the pill shows pressed
 */
function revisitFor(inbox: ReviewInbox, change: CommentChange, id: string, parts: Set<string>): void {
  if (takesAMark(change)) inbox.noteComment(id, parts)
  else if (change.action === "delete" || change.action === "clear") inbox.dropComment(id)
}

/**
 * The epic page's log line for `change`, when it takes away or brings back a comment Claude HAD (epic `epic-engine`
 * I514);  else `undefined`.
 * - `clear`:  `C3 removed, cleared on the page by Ana:  it was on O5#LIST-1 ("Do this last ...")`, as every other
 *   way a comment leaves an epic page says it (`removedCommentLine()`:  `links-agree`, `epic comments delete`,
 *   `epic inbox clear`)
 * - `restore` of one that wasn't `new` (the Undo of a clear):  `C3 put back on the page (Undo)`
 * - NOT `delete`, nor its Undo:  Claude never had that comment, and its writer retypes those freely
 * - why (r125):  three answered comments went from an epic's comments file, and nothing said how:  no command had
 *   cleared them, which leaves this route, where a clear left no trace.  The session took them for lost, and wrote
 *   them back by hand.
 */
function logLineFor(change: CommentChange, id: string, cleared: Comment | undefined): string | undefined {
  if (change.action === "clear")
    return removedCommentLine(id, cleared, `cleared on the page${cleared?.by ? ` by ${cleared.by}` : ""}`)
  if (change.action === "restore" && change.comment.status !== "new")
    return `${CommentList.label(id)} put back on the page (Undo)`
  return undefined
}

/**
 * Write `line` in the log of the epic page at `file` (an edit like any other, under the page's lock).
 * - NEVER throws:  what it reports has happened already;  a line that can't be written is said in the server's log
 * - SIDE EFFECT:  writes the page
 */
async function logOnPage(root: string, file: string, line: string): Promise<void> {
  try {
    await new PlanDocFiles({ root }).edit(file, (plan) => plan.log(line))
  } catch (error) {
    console.error(`comments:  couldn't write "${line}" in the log of ${file}:  ${(error as Error).message}`)
  }
}

/** Does `change` press a Revisit on what the comment's in:  a new comment, or one put back? */
function takesAMark(change: CommentChange): boolean {
  return change.action === "add" || change.action === "restore"
}

/** Make `change` in `comments`;  returns the comment's id, as the file keys it (`c3`, asked as `C3` or the old `cm3` too). */
function changeComment(comments: CommentList, change: CommentChange): string {
  if (change.action === "add") return comments.add(change.place, change.text)
  if (change.action === "restore") return comments.restore(change.id, change.comment)
  if (change.action === "edit") comments.edit(change.id, change.text)
  else if (change.action === "reply") comments.reply(change.id, change.text)
  else if (change.action === "resolve") comments.resolve(change.id, change.how)
  else if (change.action === "reopen") comments.reopen(change.id)
  else if (change.action === "clear") comments.clear(change.id)
  else comments.remove(change.id)
  return CommentList.idOf(change.id)
}

/** The actions on one comment, by its `id`. */
const ON_ONE = ["edit", "delete", "clear", "restore", "reply", "resolve", "reopen"]

/**
 * A POST's body, checked.
 * - 400:  an unknown `action`, or what it needs missing (`anchor` and `kind` to add, `id` for the rest, the
 *   `comment` to restore);  the rest is checked by `CommentList`
 */
function toChange(body: unknown): CommentChange {
  const { page, action, id, text, anchor, kind, label, excerpt, quote, offset, comment, how } = (body ?? {}) as Record<
    string,
    unknown
  >
  const words = typeof text === "string" ? text : ""
  if (action === "add") {
    if (typeof anchor !== "string" || typeof kind !== "string")
      throw new SRV.HttpError(400, "add:  which block is it on?  (anchor, kind)")
    const place: CommentPlace = {
      anchor,
      kind,
      label: typeof label === "string" ? label : "",
      excerpt: typeof excerpt === "string" ? excerpt : ""
    }
    if (typeof quote === "string") Object.assign(place, { quote, offset: Number(offset) })
    return { page, action, place, text: words }
  }
  if (typeof action !== "string" || !ON_ONE.includes(action))
    throw new SRV.HttpError(400, `action is add or ${ON_ONE.join(", ")}, not "${String(action)}"`)
  if (typeof id !== "string") throw new SRV.HttpError(400, `${action}:  which comment?`)
  if (action === "restore") {
    if (!comment || typeof comment !== "object") throw new SRV.HttpError(400, "restore:  which comment, as it was?")
    return { page, action, id, comment: comment as Comment }
  }
  if (action === "edit" || action === "reply") return { page, action, id, text: words }
  if (action === "resolve") return { page, action, id, how: typeof how === "string" ? how : "" }
  return { page, action: action as "delete" | "clear" | "reopen", id }
}

/** The first value of a query parameter. */
function one(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

/**
 * One change to a page's comments, as a POST asks for it.
 * - `page`:  the page's URL path, checked by `commentsPage()`
 */
type CommentChange =
  | { page: unknown; action: "add"; place: CommentPlace; text: string }
  | { page: unknown; action: "edit" | "reply"; id: string; text: string }
  | { page: unknown; action: "resolve"; id: string; how: string }
  | { page: unknown; action: "delete" | "clear" | "reopen"; id: string }
  | { page: unknown; action: "restore"; id: string; comment: Comment }
