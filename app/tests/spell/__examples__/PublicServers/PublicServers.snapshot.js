import { core, Thing, List, Page, Site, Place, h } from "@spell/core"
import { OpenRecord, RecordSidebar, DataSidebar, DataColumn, DataLink, DataCard, DataTable, DataTab, DataExplorer, DataExplorerPage, VisibleProperty, pickTheMainPropertiesOfCollection } from "@spell/project/@spell/library/data-explorer"

core.heading("GitHub:  a repository's issues, the people who wrote it, anyone by their login, and a search of people and repositories")
/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// ## GitHub:  a repository's issues, the people who wrote it, anyone by their login, and a search of people and repositories
/////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in GitHub.spell.
// `github` is what this wrote, from looking at the server:
//   spell place ingest https://api.github.com --into GitHub.api.spell --name github --no-ai --key-secret GITHUB_TOKEN
//     --collections "issues=/repos/solidjs/solid/issues,contributors=/repos/solidjs/solid/contributors,users=/users/{name},
//       users=/search/users?q=ryansolid,repositories=/search/repositories?q=solid"
//     --samples ryansolid,solidjs,octocat
// `spell place update GitHub.api.spell` looks again, and changes only this file and GitHub.api.json5.
// Its key is your own, named GITHUB_TOKEN, read from the environment and never written here (`gh auth token` gives one).
// Without it, GitHub answers 60 requests an hour;  with it, 5000.  A page in a browser always goes without.
// Its searches have a limit of their own:  10 a minute without a key, 30 with one.
// People and organizations are both users here:  their "kind" says which.

export class Issue extends Thing {
  // - its "url" is an issue
  static { this.declareProp("url", { type: "Issue", link: true, declaredAt: { path: "/GitHub.api.spell", start: 1488, end: 1509 } }) }
  get url() { return core.linked(this, "url", Issue) }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "repository url" is text
  //   -- an address
  static { this.declareProp("repositoryUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1511, end: 1555 } }) }
  get repositoryUrl() { return this.getProp("repositoryUrl") }
  set repositoryUrl(value) { this.setProp("repositoryUrl", value) }

  /** an address */
  // - its "labels url" is text
  //   -- an address
  static { this.declareProp("labelsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1557, end: 1597 } }) }
  get labelsUrl() { return this.getProp("labelsUrl") }
  set labelsUrl(value) { this.setProp("labelsUrl", value) }

  /** an address */
  // - its "comments url" is text
  //   -- an address
  static { this.declareProp("commentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1599, end: 1641 } }) }
  get commentsUrl() { return this.getProp("commentsUrl") }
  set commentsUrl(value) { this.setProp("commentsUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1643, end: 1683 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1685, end: 1723 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1725, end: 1746 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  // - its "number" is a number
  static { this.declareProp("number", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 1748, end: 1772 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1774, end: 1793 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "user" is an issue user
  static { this.declareProp("user", { type: "IssueUser", declaredAt: { path: "/GitHub.api.spell", start: 1795, end: 1822 } }) }
  get user() { return this.getProp("user") }
  set user(value) { this.setProp("user", value) }

  // - its "labels" is a list of labels
  static { this.declareProp("labels", { itemType: "Label", init: () => new List({ instanceType: "Label" }), declaredAt: { path: "/GitHub.api.spell", start: 1824, end: 1856 } }) }
  get labels() { return this.getProp("labels") }
  set labels(value) { this.setProp("labels", value) }

  // - its "state" is text
  static { this.declareProp("state", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1858, end: 1877 } }) }
  get state() { return this.getProp("state") }
  set state(value) { this.setProp("state", value) }

  // - its "locked" is yes or no
  static { this.declareProp("locked", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 1879, end: 1904 } }) }
  get locked() { return this.getProp("locked") }
  set locked(value) { this.setProp("locked", value) }

  // - its "assignees" is a list of assignees
  static { this.declareProp("assignees", { itemType: "Assignee", init: () => new List({ instanceType: "Assignee" }), declaredAt: { path: "/GitHub.api.spell", start: 1906, end: 1944 } }) }
  get assignees() { return this.getProp("assignees") }
  set assignees(value) { this.setProp("assignees", value) }

  // - its "comments" is a number
  static { this.declareProp("comments", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 1946, end: 1972 } }) }
  get comments() { return this.getProp("comments") }
  set comments(value) { this.setProp("comments", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 1974, end: 2000 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2002, end: 2028 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "author association" is text
  static { this.declareProp("authorAssociation", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2030, end: 2062 } }) }
  get authorAssociation() { return this.getProp("authorAssociation") }
  set authorAssociation(value) { this.setProp("authorAssociation", value) }

  // - its "issue field values" is a list of text
  static { this.declareProp("issueFieldValues", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/GitHub.api.spell", start: 2064, end: 2106 } }) }
  get issueFieldValues() { return this.getProp("issueFieldValues") }
  set issueFieldValues(value) { this.setProp("issueFieldValues", value) }

  // - its "sub issues summary" is a sub issues summary
  static { this.declareProp("subIssuesSummary", { type: "SubIssuesSummary", declaredAt: { path: "/GitHub.api.spell", start: 2108, end: 2156 } }) }
  get subIssuesSummary() { return this.getProp("subIssuesSummary") }
  set subIssuesSummary(value) { this.setProp("subIssuesSummary", value) }

  // - its "issue dependencies summary" is an issue dependencies summary
  static { this.declareProp("issueDependenciesSummary", { type: "IssueDependenciesSummary", declaredAt: { path: "/GitHub.api.spell", start: 2158, end: 2223 } }) }
  get issueDependenciesSummary() { return this.getProp("issueDependenciesSummary") }
  set issueDependenciesSummary(value) { this.setProp("issueDependenciesSummary", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2225, end: 2243 } }) }
  get body() { return this.getProp("body") }
  set body(value) { this.setProp("body", value) }

  // - its "reactions" is a reaction
  static { this.declareProp("reactions", { type: "Reaction", declaredAt: { path: "/GitHub.api.spell", start: 2245, end: 2274 } }) }
  get reactions() { return this.getProp("reactions") }
  set reactions(value) { this.setProp("reactions", value) }

  /** an address */
  // - its "timeline url" is text
  //   -- an address
  static { this.declareProp("timelineUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2276, end: 2318 } }) }
  get timelineUrl() { return this.getProp("timelineUrl") }
  set timelineUrl(value) { this.setProp("timelineUrl", value) }

  // - its "performed via github app" is a performed via github app
  static { this.declareProp("performedViaGithubApp", { type: "PerformedViaGithubApp", declaredAt: { path: "/GitHub.api.spell", start: 2320, end: 2380 } }) }
  get performedViaGithubApp() { return this.getProp("performedViaGithubApp") }
  set performedViaGithubApp(value) { this.setProp("performedViaGithubApp", value) }

  // - its "state reason" is text
  static { this.declareProp("stateReason", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2382, end: 2408 } }) }
  get stateReason() { return this.getProp("stateReason") }
  set stateReason(value) { this.setProp("stateReason", value) }

  // - its "draft" is yes or no
  static { this.declareProp("draft", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 2410, end: 2434 } }) }
  get draft() { return this.getProp("draft") }
  set draft(value) { this.setProp("draft", value) }

  // - its "pull request" is a pull request
  static { this.declareProp("pullRequest", { type: "PullRequest", declaredAt: { path: "/GitHub.api.spell", start: 2436, end: 2472 } }) }
  get pullRequest() { return this.getProp("pullRequest") }
  set pullRequest(value) { this.setProp("pullRequest", value) }

  // - its "assignee" is an assignee
  static { this.declareProp("assignee", { type: "Assignee", declaredAt: { path: "/GitHub.api.spell", start: 2474, end: 2503 } }) }
  get assignee() { return this.getProp("assignee") }
  set assignee(value) { this.setProp("assignee", value) }

  draw() {
    return h("ui-card",
      h("ui-content",
        h("ui-header",
          () => this.title,
          " ",
          h("ui-link", { link: () => this.htmlUrl, target: "_blank", "aria-label": "On GitHub" },
            h("ui-icon", { name: "github" })
          )
        ),
        h("ui-meta", "#", () => this.number, " · ", () => this.state)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#github",
    collection: "issues",
    times: ["created", "modified"]
  }

  // - it is loaded from "/repos/solidjs/solid/issues"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 1439, end: 1486 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/repos/solidjs/solid/issues"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 1439, end: 1486 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Contributor extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2588, end: 2607 } }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2609, end: 2630 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2632, end: 2672 } }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2674, end: 2699 } }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2701, end: 2734 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2736, end: 2774 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2776, end: 2819 } }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2821, end: 2864 } }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2866, end: 2905 } }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2907, end: 2948 } }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2950, end: 2997 } }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2999, end: 3046 } }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3048, end: 3087 } }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3089, end: 3129 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3131, end: 3180 } }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3182, end: 3200 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3202, end: 3230 } }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 3232, end: 3261 } }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }

  // - its "contributions" is a number
  static { this.declareProp("contributions", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 3263, end: 3294 } }) }
  get contributions() { return this.getProp("contributions") }
  set contributions(value) { this.setProp("contributions", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#github",
    collection: "contributors",
    times: ["created", "modified"]
  }

  // - it is loaded from "/repos/solidjs/solid/contributors"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2533, end: 2586 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/repos/solidjs/solid/contributors"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2533, end: 2586 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class User extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3352, end: 3371 } }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id", declaredAt: { path: "/GitHub.api.spell", start: 3373, end: 3393 } }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3395, end: 3416 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3418, end: 3458 } }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3460, end: 3485 } }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3487, end: 3520 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3522, end: 3560 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3562, end: 3605 } }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3607, end: 3650 } }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3652, end: 3691 } }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3693, end: 3734 } }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3736, end: 3783 } }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3785, end: 3832 } }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3834, end: 3873 } }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3875, end: 3915 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3917, end: 3966 } }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3968, end: 3986 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3988, end: 4016 } }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 4018, end: 4047 } }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4049, end: 4067 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "company" is text
  static { this.declareProp("company", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4069, end: 4090 } }) }
  get company() { return this.getProp("company") }
  set company(value) { this.setProp("company", value) }

  /** an address */
  // - its "blog" is text
  //   -- an address
  static { this.declareProp("blog", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4092, end: 4126 } }) }
  get blog() { return this.getProp("blog") }
  set blog(value) { this.setProp("blog", value) }

  // - its "location" is text
  static { this.declareProp("location", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4128, end: 4150 } }) }
  get location() { return this.getProp("location") }
  set location(value) { this.setProp("location", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4152, end: 4171 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "twitter username" is text
  static { this.declareProp("twitterUsername", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4173, end: 4203 } }) }
  get twitterUsername() { return this.getProp("twitterUsername") }
  set twitterUsername(value) { this.setProp("twitterUsername", value) }

  // - its "public repos" is a number
  static { this.declareProp("publicRepos", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4205, end: 4235 } }) }
  get publicRepos() { return this.getProp("publicRepos") }
  set publicRepos(value) { this.setProp("publicRepos", value) }

  // - its "public gists" is a number
  static { this.declareProp("publicGists", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4237, end: 4267 } }) }
  get publicGists() { return this.getProp("publicGists") }
  set publicGists(value) { this.setProp("publicGists", value) }

  // - its "followers" is a number
  static { this.declareProp("followers", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4269, end: 4296 } }) }
  get followers() { return this.getProp("followers") }
  set followers(value) { this.setProp("followers", value) }

  // - its "following" is a number
  static { this.declareProp("following", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4298, end: 4325 } }) }
  get following() { return this.getProp("following") }
  set following(value) { this.setProp("following", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 4327, end: 4353 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 4355, end: 4381 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "bio" is text
  static { this.declareProp("bio", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4383, end: 4400 } }) }
  get bio() { return this.getProp("bio") }
  set bio(value) { this.setProp("bio", value) }

  /** Their own page, in the GitHub tab */
  lookAtUser() {
    return core.steps(this, function* lookAtUser() {
      publicServers.github.showing = this
    })
  }

  /** Put their page away again, with its Back button */
  lookAwayFromUser() {
    return core.steps(this, function* lookAwayFromUser() {
      publicServers.github.showing = undefined
    })
  }

  draw() {
    return h("ui-card", {
      onClick: core.pressed(this, () => core.steps(this, function* () { yield this.lookAtUser() })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
    },
      h("ui-content",
        h("ui-stack", { direction: "horizontal", align: "center", spacing: "sm" },
          h("ui-image", { src: () => this.avatarUrl, alt: "", size: "mini", appearance: "circular" }),
          h("ui-stack", { spacing: "none", align: "start" },
            h("ui-header",
              () => this.login,
              " ",
              h("ui-link", { link: () => this.htmlUrl, target: "_blank", "aria-label": "On GitHub" },
                h("ui-icon", { name: "github" })
              )
            ),
            h("ui-meta", () => this.type)
          )
        )
      )
    )
  }

  drawPage() {
    return h("ui-stack", { spacing: "xl", part: "page" },
      h("ui-stack", { direction: "horizontal", align: "center", spacing: "sm" },
        h("ui-button", {
          icon: "arrow left",
          appearance: "basic",
          "aria-label": "Back",
          title: "Back",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.lookAwayFromUser() })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }),
        h("ui-header", { size: "large" },
          () => this.name ? this.name : this.login,
          " ",
          h("ui-link", { link: () => this.htmlUrl, target: "_blank", "aria-label": "On GitHub" },
            h("ui-icon", { name: "github" })
          )
        )
      ),
      h("ui-stack", { direction: "horizontal", wrap: true, align: "start", spacing: "md" },
        h("ui-image", { src: () => this.avatarUrl, alt: "", size: "small", appearance: "rounded" }),
        h("ui-stack", { spacing: "sm" },
          h("ui-text", { color: "grey" }, () => this.login, " · ", () => this.type),
          () => core.drawIf(() => this.bio, () => [h("ui-text", () => this.bio)]),
          () => core.drawIf(() => this.createdAt, () => [
            h("ui-text", { size: "small", color: "grey" },
              () => this.publicRepos,
              " public repositories · ",
              () => this.followers,
              " followers"
            )
          ])
        )
      ),
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "medium" }, "Most popular"),
        () => core.drawRead(async () => await core.savedThings(Repository, { search: { "*": `user:${this.login} sort:stars` } }, "as drawn"), (repository) => core.drawThing(repository), {
          waitingSay: () => "Asking GitHub",
          none: () => h("ui-text", { part: "page" }, "Nothing public yet."),
          paging: () => "pages",
          items: () => h("ui-cards", { columns: "3", doubling: true, stackable: true, part: "page" })
        })
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#github",
    collection: "users",
    times: ["created", "modified"]
  }

  // - it is loaded from "/users/{name}"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 3317, end: 3350 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/users/{name}"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 3317, end: 3350 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}
core.describeAction(User, "lookAtUser", { title: "Look at It", undoneAs: "Look at It" })
core.describeAction(User, "lookAwayFromUser", { title: "Look Away from It", undoneAs: "Look Away from It" })

export class IssueUser extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text" }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id" }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text" }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text" }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text" }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text" }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text" }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text" }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text" }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text" }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text" }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text" }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text" }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text" }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text" }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice" }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }
}

export class Label extends Thing {
  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id" }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "color" is text
  static { this.declareProp("color", { type: "text" }) }
  get color() { return this.getProp("color") }
  set color(value) { this.setProp("color", value) }

  // - its "default" is yes or no
  static { this.declareProp("default", { type: "choice" }) }
  get default() { return this.getProp("default") }
  set default(value) { this.setProp("default", value) }

  // - its "description" is text
  static { this.declareProp("description", { type: "text" }) }
  get description() { return this.getProp("description") }
  set description(value) { this.setProp("description", value) }
}

export class SubIssuesSummary extends Thing {
  // - its "total" is a number
  static { this.declareProp("total", { type: "number" }) }
  get total() { return this.getProp("total") }
  set total(value) { this.setProp("total", value) }

  // - its "completed" is a number
  static { this.declareProp("completed", { type: "number" }) }
  get completed() { return this.getProp("completed") }
  set completed(value) { this.setProp("completed", value) }

  // - its "percent completed" is a number
  static { this.declareProp("percentCompleted", { type: "number" }) }
  get percentCompleted() { return this.getProp("percentCompleted") }
  set percentCompleted(value) { this.setProp("percentCompleted", value) }
}

export class IssueDependenciesSummary extends Thing {
  // - its "blocked by" is a number
  static { this.declareProp("blockedBy", { type: "number" }) }
  get blockedBy() { return this.getProp("blockedBy") }
  set blockedBy(value) { this.setProp("blockedBy", value) }

  // - its "total blocked by" is a number
  static { this.declareProp("totalBlockedBy", { type: "number" }) }
  get totalBlockedBy() { return this.getProp("totalBlockedBy") }
  set totalBlockedBy(value) { this.setProp("totalBlockedBy", value) }

  // - its "blocking" is a number
  static { this.declareProp("blocking", { type: "number" }) }
  get blocking() { return this.getProp("blocking") }
  set blocking(value) { this.setProp("blocking", value) }

  // - its "total blocking" is a number
  static { this.declareProp("totalBlocking", { type: "number" }) }
  get totalBlocking() { return this.getProp("totalBlocking") }
  set totalBlocking(value) { this.setProp("totalBlocking", value) }
}

export class Reaction extends Thing {
  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  // - its "total count" is a number
  static { this.declareProp("totalCount", { type: "number" }) }
  get totalCount() { return this.getProp("totalCount") }
  set totalCount(value) { this.setProp("totalCount", value) }

  // - its "laugh" is a number
  static { this.declareProp("laugh", { type: "number" }) }
  get laugh() { return this.getProp("laugh") }
  set laugh(value) { this.setProp("laugh", value) }

  // - its "hooray" is a number
  static { this.declareProp("hooray", { type: "number" }) }
  get hooray() { return this.getProp("hooray") }
  set hooray(value) { this.setProp("hooray", value) }

  // - its "confused" is a number
  static { this.declareProp("confused", { type: "number" }) }
  get confused() { return this.getProp("confused") }
  set confused(value) { this.setProp("confused", value) }

  // - its "heart" is a number
  static { this.declareProp("heart", { type: "number" }) }
  get heart() { return this.getProp("heart") }
  set heart(value) { this.setProp("heart", value) }

  // - its "rocket" is a number
  static { this.declareProp("rocket", { type: "number" }) }
  get rocket() { return this.getProp("rocket") }
  set rocket(value) { this.setProp("rocket", value) }

  // - its "eyes" is a number
  static { this.declareProp("eyes", { type: "number" }) }
  get eyes() { return this.getProp("eyes") }
  set eyes(value) { this.setProp("eyes", value) }
}

export class PerformedViaGithubApp extends Thing {
  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id" }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "client id" is text
  static { this.declareProp("clientId", { type: "text" }) }
  get clientId() { return this.getProp("clientId") }
  set clientId(value) { this.setProp("clientId", value) }

  // - its "slug" is text
  static { this.declareProp("slug", { type: "text" }) }
  get slug() { return this.getProp("slug") }
  set slug(value) { this.setProp("slug", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  // - its "owner" is an owner
  static { this.declareProp("owner", { type: "Owner" }) }
  get owner() { return this.getProp("owner") }
  set owner(value) { this.setProp("owner", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "description" is text
  static { this.declareProp("description", { type: "text" }) }
  get description() { return this.getProp("description") }
  set description(value) { this.setProp("description", value) }

  /** an address */
  // - its "external url" is text
  //   -- an address
  static { this.declareProp("externalUrl", { type: "text" }) }
  get externalUrl() { return this.getProp("externalUrl") }
  set externalUrl(value) { this.setProp("externalUrl", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text" }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date" }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date" }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "permissions" is a permission
  static { this.declareProp("permissions", { type: "Permission" }) }
  get permissions() { return this.getProp("permissions") }
  set permissions(value) { this.setProp("permissions", value) }

  // - its "events" is a list of text
  static { this.declareProp("events", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }
  get events() { return this.getProp("events") }
  set events(value) { this.setProp("events", value) }
}

export class Owner extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text" }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id" }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text" }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text" }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text" }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text" }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text" }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text" }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text" }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text" }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text" }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text" }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text" }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text" }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text" }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice" }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }
}

export class Permission extends Thing {
  // - its "actions" is text
  static { this.declareProp("actions", { type: "text" }) }
  get actions() { return this.getProp("actions") }
  set actions(value) { this.setProp("actions", value) }

  // - its "administration" is text
  static { this.declareProp("administration", { type: "text" }) }
  get administration() { return this.getProp("administration") }
  set administration(value) { this.setProp("administration", value) }

  // - its "checks" is text
  static { this.declareProp("checks", { type: "text" }) }
  get checks() { return this.getProp("checks") }
  set checks(value) { this.setProp("checks", value) }

  // - its "contents" is text
  static { this.declareProp("contents", { type: "text" }) }
  get contents() { return this.getProp("contents") }
  set contents(value) { this.setProp("contents", value) }

  // - its "discussions" is text
  static { this.declareProp("discussions", { type: "text" }) }
  get discussions() { return this.getProp("discussions") }
  set discussions(value) { this.setProp("discussions", value) }

  // - its "issues" is text
  static { this.declareProp("issues", { type: "text" }) }
  get issues() { return this.getProp("issues") }
  set issues(value) { this.setProp("issues", value) }

  // - its "members" is text
  static { this.declareProp("members", { type: "text" }) }
  get members() { return this.getProp("members") }
  set members(value) { this.setProp("members", value) }

  // - its "merge queues" is text
  static { this.declareProp("mergeQueues", { type: "text" }) }
  get mergeQueues() { return this.getProp("mergeQueues") }
  set mergeQueues(value) { this.setProp("mergeQueues", value) }

  // - its "metadata" is text
  static { this.declareProp("metadata", { type: "text" }) }
  get metadata() { return this.getProp("metadata") }
  set metadata(value) { this.setProp("metadata", value) }

  // - its "pull requests" is text
  static { this.declareProp("pullRequests", { type: "text" }) }
  get pullRequests() { return this.getProp("pullRequests") }
  set pullRequests(value) { this.setProp("pullRequests", value) }

  // - its "repository hooks" is text
  static { this.declareProp("repositoryHooks", { type: "text" }) }
  get repositoryHooks() { return this.getProp("repositoryHooks") }
  set repositoryHooks(value) { this.setProp("repositoryHooks", value) }

  // - its "statuses" is text
  static { this.declareProp("statuses", { type: "text" }) }
  get statuses() { return this.getProp("statuses") }
  set statuses(value) { this.setProp("statuses", value) }

  // - its "workflows" is text
  static { this.declareProp("workflows", { type: "text" }) }
  get workflows() { return this.getProp("workflows") }
  set workflows(value) { this.setProp("workflows", value) }

  // - its "repository creation" is text
  static { this.declareProp("repositoryCreation", { type: "text" }) }
  get repositoryCreation() { return this.getProp("repositoryCreation") }
  set repositoryCreation(value) { this.setProp("repositoryCreation", value) }
}

export class PullRequest extends Thing {
  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text" }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "diff url" is text
  //   -- an address
  static { this.declareProp("diffUrl", { type: "text" }) }
  get diffUrl() { return this.getProp("diffUrl") }
  set diffUrl(value) { this.setProp("diffUrl", value) }

  /** an address */
  // - its "patch url" is text
  //   -- an address
  static { this.declareProp("patchUrl", { type: "text" }) }
  get patchUrl() { return this.getProp("patchUrl") }
  set patchUrl(value) { this.setProp("patchUrl", value) }
}

export class Repository extends Thing {
  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7692, end: 7713 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7715, end: 7733 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "full name" is text
  static { this.declareProp("fullName", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7735, end: 7758 } }) }
  get fullName() { return this.getProp("fullName") }
  set fullName(value) { this.setProp("fullName", value) }

  // - its "private" is yes or no
  static { this.declareProp("private", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 7760, end: 7786 } }) }
  get private() { return this.getProp("private") }
  set private(value) { this.setProp("private", value) }

  // - its "owner" is an owner
  static { this.declareProp("owner", { type: "Owner", declaredAt: { path: "/GitHub.api.spell", start: 7788, end: 7811 } }) }
  get owner() { return this.getProp("owner") }
  set owner(value) { this.setProp("owner", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7813, end: 7851 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  // - its "description" is text
  static { this.declareProp("description", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7853, end: 7878 } }) }
  get description() { return this.getProp("description") }
  set description(value) { this.setProp("description", value) }

  // - its "fork" is yes or no
  static { this.declareProp("fork", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 7880, end: 7903 } }) }
  get fork() { return this.getProp("fork") }
  set fork(value) { this.setProp("fork", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7905, end: 7938 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "forks url" is text
  //   -- an address
  static { this.declareProp("forksUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7940, end: 7979 } }) }
  get forksUrl() { return this.getProp("forksUrl") }
  set forksUrl(value) { this.setProp("forksUrl", value) }

  /** an address */
  // - its "keys url" is text
  //   -- an address
  static { this.declareProp("keysUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7981, end: 8019 } }) }
  get keysUrl() { return this.getProp("keysUrl") }
  set keysUrl(value) { this.setProp("keysUrl", value) }

  /** an address */
  // - its "collaborators url" is text
  //   -- an address
  static { this.declareProp("collaboratorsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8021, end: 8068 } }) }
  get collaboratorsUrl() { return this.getProp("collaboratorsUrl") }
  set collaboratorsUrl(value) { this.setProp("collaboratorsUrl", value) }

  /** an address */
  // - its "teams url" is text
  //   -- an address
  static { this.declareProp("teamsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8070, end: 8109 } }) }
  get teamsUrl() { return this.getProp("teamsUrl") }
  set teamsUrl(value) { this.setProp("teamsUrl", value) }

  /** an address */
  // - its "hooks url" is text
  //   -- an address
  static { this.declareProp("hooksUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8111, end: 8150 } }) }
  get hooksUrl() { return this.getProp("hooksUrl") }
  set hooksUrl(value) { this.setProp("hooksUrl", value) }

  /** an address */
  // - its "issue events url" is text
  //   -- an address
  static { this.declareProp("issueEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8152, end: 8198 } }) }
  get issueEventsUrl() { return this.getProp("issueEventsUrl") }
  set issueEventsUrl(value) { this.setProp("issueEventsUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8200, end: 8240 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "assignees url" is text
  //   -- an address
  static { this.declareProp("assigneesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8242, end: 8285 } }) }
  get assigneesUrl() { return this.getProp("assigneesUrl") }
  set assigneesUrl(value) { this.setProp("assigneesUrl", value) }

  /** an address */
  // - its "branches url" is text
  //   -- an address
  static { this.declareProp("branchesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8287, end: 8329 } }) }
  get branchesUrl() { return this.getProp("branchesUrl") }
  set branchesUrl(value) { this.setProp("branchesUrl", value) }

  /** an address */
  // - its "tags url" is text
  //   -- an address
  static { this.declareProp("tagsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8331, end: 8369 } }) }
  get tagsUrl() { return this.getProp("tagsUrl") }
  set tagsUrl(value) { this.setProp("tagsUrl", value) }

  /** an address */
  // - its "blobs url" is text
  //   -- an address
  static { this.declareProp("blobsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8371, end: 8410 } }) }
  get blobsUrl() { return this.getProp("blobsUrl") }
  set blobsUrl(value) { this.setProp("blobsUrl", value) }

  /** an address */
  // - its "git tags url" is text
  //   -- an address
  static { this.declareProp("gitTagsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8412, end: 8454 } }) }
  get gitTagsUrl() { return this.getProp("gitTagsUrl") }
  set gitTagsUrl(value) { this.setProp("gitTagsUrl", value) }

  /** an address */
  // - its "git refs url" is text
  //   -- an address
  static { this.declareProp("gitRefsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8456, end: 8498 } }) }
  get gitRefsUrl() { return this.getProp("gitRefsUrl") }
  set gitRefsUrl(value) { this.setProp("gitRefsUrl", value) }

  /** an address */
  // - its "trees url" is text
  //   -- an address
  static { this.declareProp("treesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8500, end: 8539 } }) }
  get treesUrl() { return this.getProp("treesUrl") }
  set treesUrl(value) { this.setProp("treesUrl", value) }

  /** an address */
  // - its "statuses url" is text
  //   -- an address
  static { this.declareProp("statusesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8541, end: 8583 } }) }
  get statusesUrl() { return this.getProp("statusesUrl") }
  set statusesUrl(value) { this.setProp("statusesUrl", value) }

  /** an address */
  // - its "languages url" is text
  //   -- an address
  static { this.declareProp("languagesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8585, end: 8628 } }) }
  get languagesUrl() { return this.getProp("languagesUrl") }
  set languagesUrl(value) { this.setProp("languagesUrl", value) }

  /** an address */
  // - its "stargazers url" is text
  //   -- an address
  static { this.declareProp("stargazersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8630, end: 8674 } }) }
  get stargazersUrl() { return this.getProp("stargazersUrl") }
  set stargazersUrl(value) { this.setProp("stargazersUrl", value) }

  /** an address */
  // - its "contributors url" is text
  //   -- an address
  static { this.declareProp("contributorsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8676, end: 8722 } }) }
  get contributorsUrl() { return this.getProp("contributorsUrl") }
  set contributorsUrl(value) { this.setProp("contributorsUrl", value) }

  /** an address */
  // - its "subscribers url" is text
  //   -- an address
  static { this.declareProp("subscribersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8724, end: 8769 } }) }
  get subscribersUrl() { return this.getProp("subscribersUrl") }
  set subscribersUrl(value) { this.setProp("subscribersUrl", value) }

  /** an address */
  // - its "subscription url" is text
  //   -- an address
  static { this.declareProp("subscriptionUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8771, end: 8817 } }) }
  get subscriptionUrl() { return this.getProp("subscriptionUrl") }
  set subscriptionUrl(value) { this.setProp("subscriptionUrl", value) }

  /** an address */
  // - its "commits url" is text
  //   -- an address
  static { this.declareProp("commitsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8819, end: 8860 } }) }
  get commitsUrl() { return this.getProp("commitsUrl") }
  set commitsUrl(value) { this.setProp("commitsUrl", value) }

  /** an address */
  // - its "git commits url" is text
  //   -- an address
  static { this.declareProp("gitCommitsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8862, end: 8907 } }) }
  get gitCommitsUrl() { return this.getProp("gitCommitsUrl") }
  set gitCommitsUrl(value) { this.setProp("gitCommitsUrl", value) }

  /** an address */
  // - its "comments url" is text
  //   -- an address
  static { this.declareProp("commentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8909, end: 8951 } }) }
  get commentsUrl() { return this.getProp("commentsUrl") }
  set commentsUrl(value) { this.setProp("commentsUrl", value) }

  /** an address */
  // - its "issue comment url" is text
  //   -- an address
  static { this.declareProp("issueCommentUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8953, end: 9000 } }) }
  get issueCommentUrl() { return this.getProp("issueCommentUrl") }
  set issueCommentUrl(value) { this.setProp("issueCommentUrl", value) }

  /** an address */
  // - its "contents url" is text
  //   -- an address
  static { this.declareProp("contentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9002, end: 9044 } }) }
  get contentsUrl() { return this.getProp("contentsUrl") }
  set contentsUrl(value) { this.setProp("contentsUrl", value) }

  /** an address */
  // - its "compare url" is text
  //   -- an address
  static { this.declareProp("compareUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9046, end: 9087 } }) }
  get compareUrl() { return this.getProp("compareUrl") }
  set compareUrl(value) { this.setProp("compareUrl", value) }

  /** an address */
  // - its "merges url" is text
  //   -- an address
  static { this.declareProp("mergesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9089, end: 9129 } }) }
  get mergesUrl() { return this.getProp("mergesUrl") }
  set mergesUrl(value) { this.setProp("mergesUrl", value) }

  /** an address */
  // - its "archive url" is text
  //   -- an address
  static { this.declareProp("archiveUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9131, end: 9172 } }) }
  get archiveUrl() { return this.getProp("archiveUrl") }
  set archiveUrl(value) { this.setProp("archiveUrl", value) }

  /** an address */
  // - its "downloads url" is text
  //   -- an address
  static { this.declareProp("downloadsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9174, end: 9217 } }) }
  get downloadsUrl() { return this.getProp("downloadsUrl") }
  set downloadsUrl(value) { this.setProp("downloadsUrl", value) }

  /** an address */
  // - its "issues url" is text
  //   -- an address
  static { this.declareProp("issuesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9219, end: 9259 } }) }
  get issuesUrl() { return this.getProp("issuesUrl") }
  set issuesUrl(value) { this.setProp("issuesUrl", value) }

  /** an address */
  // - its "pulls url" is text
  //   -- an address
  static { this.declareProp("pullsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9261, end: 9300 } }) }
  get pullsUrl() { return this.getProp("pullsUrl") }
  set pullsUrl(value) { this.setProp("pullsUrl", value) }

  /** an address */
  // - its "milestones url" is text
  //   -- an address
  static { this.declareProp("milestonesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9302, end: 9346 } }) }
  get milestonesUrl() { return this.getProp("milestonesUrl") }
  set milestonesUrl(value) { this.setProp("milestonesUrl", value) }

  /** an address */
  // - its "notifications url" is text
  //   -- an address
  static { this.declareProp("notificationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9348, end: 9395 } }) }
  get notificationsUrl() { return this.getProp("notificationsUrl") }
  set notificationsUrl(value) { this.setProp("notificationsUrl", value) }

  /** an address */
  // - its "labels url" is text
  //   -- an address
  static { this.declareProp("labelsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9397, end: 9437 } }) }
  get labelsUrl() { return this.getProp("labelsUrl") }
  set labelsUrl(value) { this.setProp("labelsUrl", value) }

  /** an address */
  // - its "releases url" is text
  //   -- an address
  static { this.declareProp("releasesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9439, end: 9481 } }) }
  get releasesUrl() { return this.getProp("releasesUrl") }
  set releasesUrl(value) { this.setProp("releasesUrl", value) }

  /** an address */
  // - its "deployments url" is text
  //   -- an address
  static { this.declareProp("deploymentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9483, end: 9528 } }) }
  get deploymentsUrl() { return this.getProp("deploymentsUrl") }
  set deploymentsUrl(value) { this.setProp("deploymentsUrl", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9530, end: 9556 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9558, end: 9584 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "pushed at" is a date
  static { this.declareProp("pushedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9586, end: 9611 } }) }
  get pushedAt() { return this.getProp("pushedAt") }
  set pushedAt(value) { this.setProp("pushedAt", value) }

  // - its "git url" is text
  static { this.declareProp("gitUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9613, end: 9634 } }) }
  get gitUrl() { return this.getProp("gitUrl") }
  set gitUrl(value) { this.setProp("gitUrl", value) }

  // - its "ssh url" is text
  static { this.declareProp("sshUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9636, end: 9657 } }) }
  get sshUrl() { return this.getProp("sshUrl") }
  set sshUrl(value) { this.setProp("sshUrl", value) }

  /** an address */
  // - its "clone url" is text
  //   -- an address
  static { this.declareProp("cloneUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9659, end: 9698 } }) }
  get cloneUrl() { return this.getProp("cloneUrl") }
  set cloneUrl(value) { this.setProp("cloneUrl", value) }

  /** an address */
  // - its "svn url" is text
  //   -- an address
  static { this.declareProp("svnUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9700, end: 9737 } }) }
  get svnUrl() { return this.getProp("svnUrl") }
  set svnUrl(value) { this.setProp("svnUrl", value) }

  // - its "homepage" is text
  static { this.declareProp("homepage", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9739, end: 9761 } }) }
  get homepage() { return this.getProp("homepage") }
  set homepage(value) { this.setProp("homepage", value) }

  // - its "size" is a number
  static { this.declareProp("size", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9763, end: 9785 } }) }
  get size() { return this.getProp("size") }
  set size(value) { this.setProp("size", value) }

  // - its "stargazers count" is a number
  static { this.declareProp("stargazersCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9787, end: 9821 } }) }
  get stargazersCount() { return this.getProp("stargazersCount") }
  set stargazersCount(value) { this.setProp("stargazersCount", value) }

  // - its "watchers count" is a number
  static { this.declareProp("watchersCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9823, end: 9855 } }) }
  get watchersCount() { return this.getProp("watchersCount") }
  set watchersCount(value) { this.setProp("watchersCount", value) }

  // - its "language" is text
  static { this.declareProp("language", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9857, end: 9879 } }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  // - its "issues" is yes or no, stored as "has_issues"
  static { this.declareProp("issues", { type: "choice", storedAs: "has_issues", declaredAt: { path: "/GitHub.api.spell", start: 9881, end: 9930 } }) }
  get issues() { return this.getProp("issues") }
  set issues(value) { this.setProp("issues", value) }

  // - its "projects" is yes or no, stored as "has_projects"
  static { this.declareProp("projects", { type: "choice", storedAs: "has_projects", declaredAt: { path: "/GitHub.api.spell", start: 9932, end: 9985 } }) }
  get projects() { return this.getProp("projects") }
  set projects(value) { this.setProp("projects", value) }

  // - its "downloads" is yes or no, stored as "has_downloads"
  static { this.declareProp("downloads", { type: "choice", storedAs: "has_downloads", declaredAt: { path: "/GitHub.api.spell", start: 9987, end: 10042 } }) }
  get downloads() { return this.getProp("downloads") }
  set downloads(value) { this.setProp("downloads", value) }

  // - its "wiki" is yes or no, stored as "has_wiki"
  static { this.declareProp("wiki", { type: "choice", storedAs: "has_wiki", declaredAt: { path: "/GitHub.api.spell", start: 10044, end: 10089 } }) }
  get wiki() { return this.getProp("wiki") }
  set wiki(value) { this.setProp("wiki", value) }

  // - its "pages" is yes or no, stored as "has_pages"
  static { this.declareProp("pages", { type: "choice", storedAs: "has_pages", declaredAt: { path: "/GitHub.api.spell", start: 10091, end: 10138 } }) }
  get pages() { return this.getProp("pages") }
  set pages(value) { this.setProp("pages", value) }

  // - its "discussions" is yes or no, stored as "has_discussions"
  static { this.declareProp("discussions", { type: "choice", storedAs: "has_discussions", declaredAt: { path: "/GitHub.api.spell", start: 10140, end: 10199 } }) }
  get discussions() { return this.getProp("discussions") }
  set discussions(value) { this.setProp("discussions", value) }

  // - its "forks count" is a number
  static { this.declareProp("forksCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10201, end: 10230 } }) }
  get forksCount() { return this.getProp("forksCount") }
  set forksCount(value) { this.setProp("forksCount", value) }

  // - its "archived" is yes or no
  static { this.declareProp("archived", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10232, end: 10259 } }) }
  get archived() { return this.getProp("archived") }
  set archived(value) { this.setProp("archived", value) }

  // - its "disabled" is yes or no
  static { this.declareProp("disabled", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10261, end: 10288 } }) }
  get disabled() { return this.getProp("disabled") }
  set disabled(value) { this.setProp("disabled", value) }

  // - its "open issues count" is a number
  static { this.declareProp("openIssuesCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10290, end: 10325 } }) }
  get openIssuesCount() { return this.getProp("openIssuesCount") }
  set openIssuesCount(value) { this.setProp("openIssuesCount", value) }

  // - its "license" is a license
  static { this.declareProp("license", { type: "License", declaredAt: { path: "/GitHub.api.spell", start: 10327, end: 10353 } }) }
  get license() { return this.getProp("license") }
  set license(value) { this.setProp("license", value) }

  // - its "allow forking" is yes or no
  static { this.declareProp("allowForking", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10355, end: 10387 } }) }
  get allowForking() { return this.getProp("allowForking") }
  set allowForking(value) { this.setProp("allowForking", value) }

  // - its "template" is yes or no, stored as "is_template"
  static { this.declareProp("template", { type: "choice", storedAs: "is_template", declaredAt: { path: "/GitHub.api.spell", start: 10389, end: 10441 } }) }
  get template() { return this.getProp("template") }
  set template(value) { this.setProp("template", value) }

  // - its "web commit signoff required" is yes or no
  static { this.declareProp("webCommitSignoffRequired", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10443, end: 10489 } }) }
  get webCommitSignoffRequired() { return this.getProp("webCommitSignoffRequired") }
  set webCommitSignoffRequired(value) { this.setProp("webCommitSignoffRequired", value) }

  // - its "pull requests" is yes or no, stored as "has_pull_requests"
  static { this.declareProp("pullRequests", { type: "choice", storedAs: "has_pull_requests", declaredAt: { path: "/GitHub.api.spell", start: 10491, end: 10554 } }) }
  get pullRequests() { return this.getProp("pullRequests") }
  set pullRequests(value) { this.setProp("pullRequests", value) }

  // - its "pull request creation policy" is text
  static { this.declareProp("pullRequestCreationPolicy", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10556, end: 10598 } }) }
  get pullRequestCreationPolicy() { return this.getProp("pullRequestCreationPolicy") }
  set pullRequestCreationPolicy(value) { this.setProp("pullRequestCreationPolicy", value) }

  // - its "topics" is a list of users
  static { this.declareProp("topics", { itemType: "User", init: () => new List({ instanceType: "User" }), declaredAt: { path: "/GitHub.api.spell", start: 10600, end: 10631 } }) }
  get topics() { return core.linked(this, "topics", User) }
  set topics(value) { this.setProp("topics", value) }

  // - its "visibility" is text
  static { this.declareProp("visibility", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10633, end: 10657 } }) }
  get visibility() { return this.getProp("visibility") }
  set visibility(value) { this.setProp("visibility", value) }

  // - its "forks" is a number
  static { this.declareProp("forks", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10659, end: 10682 } }) }
  get forks() { return this.getProp("forks") }
  set forks(value) { this.setProp("forks", value) }

  // - its "open issues" is a number
  static { this.declareProp("openIssues", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10684, end: 10713 } }) }
  get openIssues() { return this.getProp("openIssues") }
  set openIssues(value) { this.setProp("openIssues", value) }

  // - its "watchers" is a number
  static { this.declareProp("watchers", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10715, end: 10741 } }) }
  get watchers() { return this.getProp("watchers") }
  set watchers(value) { this.setProp("watchers", value) }

  // - its "default branch" is text
  static { this.declareProp("defaultBranch", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10743, end: 10771 } }) }
  get defaultBranch() { return this.getProp("defaultBranch") }
  set defaultBranch(value) { this.setProp("defaultBranch", value) }

  // - its "permissions" is a permission
  static { this.declareProp("permissions", { type: "Permission", declaredAt: { path: "/GitHub.api.spell", start: 10773, end: 10806 } }) }
  get permissions() { return this.getProp("permissions") }
  set permissions(value) { this.setProp("permissions", value) }

  // - its "score" is a number
  static { this.declareProp("score", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10808, end: 10831 } }) }
  get score() { return this.getProp("score") }
  set score(value) { this.setProp("score", value) }

  draw() {
    return h("ui-card",
      h("ui-content",
        h("ui-header",
          () => this.fullName,
          " ",
          h("ui-link", { link: () => this.htmlUrl, target: "_blank", "aria-label": "On GitHub" },
            h("ui-icon", { name: "github" })
          )
        ),
        h("ui-meta",
          "★ ",
          () => this.stargazersCount,
          () => core.drawIf(() => this.language, () => [" · ", () => this.language])
        ),
        h("ui-description", () => this.description)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#github",
    collection: "repositories",
    times: ["created", "modified"]
  }

  // - it lives in github
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 7672, end: 7690 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in github
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 7672, end: 7690 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Assignee extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text" }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id" }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text" }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text" }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text" }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text" }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text" }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text" }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text" }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text" }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text" }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text" }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text" }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text" }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text" }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice" }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }
}

export class License extends Thing {
  // - its "key" is text
  static { this.declareProp("key", { type: "text" }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "spdx id" is text
  static { this.declareProp("spdxId", { type: "text" }) }
  get spdxId() { return this.getProp("spdxId") }
  set spdxId(value) { this.setProp("spdxId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text" }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }
}

export class Github extends Place {}
export const github = core.place(new Github(), {
  name: "@spell/examples/PublicServers#github",
  kind: "web server",
  at: "https://api.github.com",
  keyNamed: "GITHUB_TOKEN",
  keyIfSet: true,
  nextPageInLink: true,
  pageSize: 100,
  pageSizeAskedWith: "per_page",
  checkedEvery: 2400,
  namesLike: "repository_url",
  collections: {
    issues: { at: "/repos/solidjs/solid/issues" },
    contributors: { at: "/repos/solidjs/solid/contributors" },
    users: {
      searches: {
        param: "q",
        fields: [],
        at: "/search/users"
      },
      at: "/users/{id}",
      fields: { id: "login" }
    },
    repositories: {
      searches: {
        param: "q",
        fields: [],
        at: "/search/repositories"
      },
      at: "/search/repositories",
      searchedOnly: true
    }
  }
})

// -----------
core.heading("GitHub")
////////////
// ## GitHub
////////////
// Anyone on GitHub, a person or an organization, and any repository, found by what you type.
// Every thing it shows is in GitHub.api.spell, as `spell place ingest` wrote it;  each type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// A page in a browser holds no key:  it may search 10 times a minute, so the field waits for you to stop typing.

export class GithubPage extends Thing {
  // - its "search" is text
  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  // - its "showing" is a user
  static { this.declareProp("showing", { type: "User", link: true }) }
  get showing() { return core.linked(this, "showing", User) }
  set showing(value) { this.setProp("showing", value) }

  create() {
    this.search = "solid"
  }

  tryWords(words) {
    return core.steps(this, function* tryWords() {
      this.showing = undefined
      this.search = words
    })
  }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-form", { "prop:value": this },
        h("ui-stack", { spacing: "sm" },
          h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between", spacing: "sm" },
            h("ui-header", { size: "large" }, "People and code, on GitHub"),
            h("ui-search", {
              name: "search",
              parameter: "who",
              icon: "search",
              placeholder: "A person, an organization, a repository",
              "aria-label": "Search GitHub"
            })
          ),
          h("ui-toolbar", { appearance: "secondary", size: "small", "aria-label": "Try a search" },
            h("ui-text", { slot: "title", size: "small", color: "grey" }, "Try"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("ryansolid") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "ryansolid"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("solidjs") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "solidjs"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("vite") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "vite"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("torvalds") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "torvalds"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("spreadsheet") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "spreadsheet")
          )
        )
      ),
      () => this.drawFound(),
      () => this.drawIssues(),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://docs.github.com/en/rest" }, "GitHub's REST API"),
        ", asked for as you look."
      )
    )
  }

  drawIssues() {
    // Solid's newest issues and pull requests, told apart:  GitHub lists both as issues, and only a pull request has a pull request
    return h("ui-stack", { spacing: "sm", part: "issues" },
      h("ui-header", { size: "medium" }, "Solid's issues"),
      () => core.drawRead(async () => await core.savedThings(
        Issue,
        {},
        "looks through",
        { first: 6, where: (issue) => issue.pullRequest === undefined }
      ), (issue) => core.drawThing(issue), {
        waitingSay: () => "Asking GitHub",
        none: () => h("ui-text", { part: "issues" }, "No open issues."),
        items: () => h("ui-cards", { columns: "3", doubling: true, stackable: true, part: "issues" })
      }),
      h("ui-header", { size: "medium" }, "Solid's pull requests"),
      () => core.drawRead(async () => await core.savedThings(
        Issue,
        {},
        "looks through",
        { first: 6, where: (issue) => issue.pullRequest !== undefined }
      ), (issue) => core.drawThing(issue), {
        waitingSay: () => "Asking GitHub",
        none: () => h("ui-text", { part: "issues" }, "No open pull requests."),
        items: () => h("ui-cards", { columns: "3", doubling: true, stackable: true, part: "issues" })
      })
    )
  }

  drawFound() { return core.drawWaiting(() => {
    // Someone's own page, while one is picked;  else what the search finds
    if (this.showing) return core.drawRead(async () => (await core.savedThingWithId(User, (await core.answerOf(this, "showing"))?.login)).drawPage(), undefined, { waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "found" }, "Asking GitHub") })
    else {
      return h("ui-stack", { spacing: "xl", part: "found" },
        h("ui-stack", { spacing: "sm" },
          h("ui-header", { size: "medium" }, "People and organizations"),
          () => core.drawRead(async () => await core.savedThings(User, { search: { "*": this.search } }, "as drawn"), (user) => core.drawThing(user), {
            waitingSay: () => "Asking GitHub",
            none: () => h("ui-text", { part: "found" }, "Nobody on GitHub goes by that."),
            paging: () => "pages",
            items: () => h("ui-cards", { columns: "4", doubling: true, stackable: true, part: "found" })
          })
        ),
        h("ui-stack", { spacing: "sm" },
          h("ui-header", { size: "medium" }, "Repositories"),
          () => core.drawRead(async () => await core.savedThings(Repository, { search: { "*": this.search } }, "as drawn"), (repository) => core.drawThing(repository), {
            waitingSay: () => "Asking GitHub",
            none: () => h("ui-text", { part: "found" }, "No repository matches that."),
            paging: () => "pages",
            items: () => h("ui-cards", { columns: "3", doubling: true, stackable: true, part: "found" })
          })
        )
      )
    }
  }) }
}
core.describeAction(GithubPage, "tryWords", { title: "Try Words", undoneAs: "Try Words" })

core.heading("Someone on GitHub")
///////////////////////
// ## Someone on GitHub
///////////////////////
// A person or an organization:  a card in a search, and a page of their own, with their bio and their most popular repositories.
// A search gives only a little of each:  their page reads them whole, by their login.

core.heading("An issue")
//////////////
// ## An issue
//////////////
// GitHub lists a pull request among a repository's issues:  this page tells them apart by its "pull request".

core.heading("A repository")
//////////////////
// ## A repository
//////////////////
// Its name, what it's for, and how many people starred it;  its GitHub icon opens it on GitHub, in a new window.

// -----------
core.heading("Open Library:  books by what they're called, who wrote them, and their covers")
///////////////////////////////////////////////////////////////////////////////////
// ## Open Library:  books by what they're called, who wrote them, and their covers
///////////////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in OpenLibrary.spell.
// `open library` is what this wrote, from looking at the server:
//   spell place ingest https://openlibrary.org --into OpenLibrary.api.spell --name "open library" --no-ai
//     --collections "books=/search.json?q=dune,authors=/authors/{name}.json,editions=/books/{name}.json"
//     --samples authors=OL79034A,editions=OL32848840M --pictures "cover_i=https://covers.openlibrary.org/b/id/{id}-M.jpg"
// `spell place update OpenLibrary.api.spell` looks again, and changes only this file and OpenLibrary.api.json5.
// It has no list of every book:  a program searches it, `every book where its title includes ...`.
// A book's editions are read from its own list of them, when its page shows them.
// Each book's authors are their ids, each read from the author's own record when something reads it;
// its cover is a picture on another server, covers.openlibrary.org, its address built from the book's cover id.

export class Book extends Thing {
  // - its "author key" is a list of text
  static { this.declareProp("authorKey", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1334, end: 1368 } }) }
  get authorKey() { return this.getProp("authorKey") }
  set authorKey(value) { this.setProp("authorKey", value) }

  // - its "authors" is a list of authors, loaded by author key
  static { this.declareProp("authors", { itemType: "Author", inPlaces: false, loadedBy: "authorKey", init: () => new List({ instanceType: "Author" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1370, end: 1426 } }) }
  get authors() { return core.linked(this, "authors", Author, "authorKey") }
  set authors(value) { core.setLinkedId(this, "authorKey", value) }

  // - its "author name" is a list of text
  static { this.declareProp("authorName", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1428, end: 1463 } }) }
  get authorName() { return this.getProp("authorName") }
  set authorName(value) { this.setProp("authorName", value) }

  // - its "cover edition key" is text
  static { this.declareProp("coverEditionKey", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1465, end: 1496 } }) }
  get coverEditionKey() { return this.getProp("coverEditionKey") }
  set coverEditionKey(value) { this.setProp("coverEditionKey", value) }

  // - its "cover edition" is an edition, loaded by cover edition key
  static { this.declareProp("coverEdition", { type: "Edition", link: true, inPlaces: false, loadedBy: "coverEditionKey", declaredAt: { path: "/OpenLibrary.api.spell", start: 1498, end: 1560 } }) }
  get coverEdition() { return core.linked(this, "coverEdition", Edition, "coverEditionKey") }
  set coverEdition(value) { core.setLinkedId(this, "coverEditionKey", value) }

  // - its "cover height" is a number
  static { this.declareProp("coverHeight", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1562, end: 1592 } }) }
  get coverHeight() { return this.getProp("coverHeight") }
  set coverHeight(value) { this.setProp("coverHeight", value) }

  /** a picture's address */
  // - its "cover i" is text
  //   -- a picture's address
  static { this.declareProp("coverI", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1594, end: 1640 } }) }
  get coverI() { return this.getProp("coverI") }
  set coverI(value) { this.setProp("coverI", value) }

  // - its "cover width" is a number
  static { this.declareProp("coverWidth", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1642, end: 1671 } }) }
  get coverWidth() { return this.getProp("coverWidth") }
  set coverWidth(value) { this.setProp("coverWidth", value) }

  // - its "ebook access" is text
  static { this.declareProp("ebookAccess", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1673, end: 1699 } }) }
  get ebookAccess() { return this.getProp("ebookAccess") }
  set ebookAccess(value) { this.setProp("ebookAccess", value) }

  // - its "edition count" is a number
  static { this.declareProp("editionCount", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1701, end: 1732 } }) }
  get editionCount() { return this.getProp("editionCount") }
  set editionCount(value) { this.setProp("editionCount", value) }

  // - its "first publish year" is a number
  static { this.declareProp("firstPublishYear", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1734, end: 1770 } }) }
  get firstPublishYear() { return this.getProp("firstPublishYear") }
  set firstPublishYear(value) { this.setProp("firstPublishYear", value) }

  // - its "fulltext" is yes or no, stored as "has_fulltext"
  static { this.declareProp("fulltext", { type: "choice", storedAs: "has_fulltext", declaredAt: { path: "/OpenLibrary.api.spell", start: 1772, end: 1825 } }) }
  get fulltext() { return this.getProp("fulltext") }
  set fulltext(value) { this.setProp("fulltext", value) }

  // - its "ia" is a list of text
  static { this.declareProp("ia", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1827, end: 1853 } }) }
  get ia() { return this.getProp("ia") }
  set ia(value) { this.setProp("ia", value) }

  // - its "ia collection" is a list of text
  static { this.declareProp("iaCollection", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1855, end: 1892 } }) }
  get iaCollection() { return this.getProp("iaCollection") }
  set iaCollection(value) { this.setProp("iaCollection", value) }

  // - its "language" is a list of text
  static { this.declareProp("language", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1894, end: 1926 } }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  // - its "lending edition s" is text
  static { this.declareProp("lendingEditionS", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1928, end: 1959 } }) }
  get lendingEditionS() { return this.getProp("lendingEditionS") }
  set lendingEditionS(value) { this.setProp("lendingEditionS", value) }

  // - its "lending identifier s" is text
  static { this.declareProp("lendingIdentifierS", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1961, end: 1995 } }) }
  get lendingIdentifierS() { return this.getProp("lendingIdentifierS") }
  set lendingIdentifierS(value) { this.setProp("lendingIdentifierS", value) }

  // - its "public scan b" is yes or no
  static { this.declareProp("publicScanB", { type: "choice", declaredAt: { path: "/OpenLibrary.api.spell", start: 1997, end: 2029 } }) }
  get publicScanB() { return this.getProp("publicScanB") }
  set publicScanB(value) { this.setProp("publicScanB", value) }

  // - its "editions" is a list of editions, loaded from "{id}/editions.json"
  static { this.declareProp("editions", { itemType: "Edition", init: () => new List({ instanceType: "Edition" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2031, end: 2101 } }) }
  get editions() { return core.linked(this, "editions", Edition) }
  set editions(value) { this.setProp("editions", value) }

  // - its "series key" is a list of text
  static { this.declareProp("seriesKey", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2103, end: 2137 } }) }
  get seriesKey() { return this.getProp("seriesKey") }
  set seriesKey(value) { this.setProp("seriesKey", value) }

  // - its "series name" is a list of text
  static { this.declareProp("seriesName", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2139, end: 2174 } }) }
  get seriesName() { return this.getProp("seriesName") }
  set seriesName(value) { this.setProp("seriesName", value) }

  // - its "series position" is a list of text
  static { this.declareProp("seriesPosition", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2176, end: 2215 } }) }
  get seriesPosition() { return this.getProp("seriesPosition") }
  set seriesPosition(value) { this.setProp("seriesPosition", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2217, end: 2236 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "subtitle" is text
  static { this.declareProp("subtitle", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2238, end: 2260 } }) }
  get subtitle() { return this.getProp("subtitle") }
  set subtitle(value) { this.setProp("subtitle", value) }

  /** Who wrote it first:  read from Open Library's record of them, by their id */
  static { this.declareProp("writer", { declaredAt: { path: "/OpenLibrary.spell", start: 1946, end: 1991 }, readsFrom: ["@spell/examples/PublicServers#open_library"] }) }
  get writer() {
    return core.getItemAt(this.authors, 0)
  }

  /** Its own page, on the library's tab */
  open() {
    return core.steps(this, function* open() {
      publicServers.library.showing = this
    })
  }

  /** Back to what the search found */
  close() {
    return core.steps(this, function* close() {
      publicServers.library.showing = undefined
    })
  }

  draw() {
    return h("ui-card", {
      class: "book",
      onClick: core.pressed(this, () => core.steps(this, function* () { yield this.open() })),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
    },
      h("ui-image", { src: () => this.coverI, alt: "", "aspect-ratio": "2:3", crop: true }),
      h("ui-content",
        h("ui-header", () => this.title),
        h("ui-meta", () => core.listShown(this.authorName), " · ", () => this.firstPublishYear)
      )
    )
  }

  drawPage() {
    return h("ui-stack", { spacing: "xl", part: "page" },
      h("ui-stack", { direction: "horizontal", align: "center", spacing: "sm" },
        h("ui-button", {
          icon: "arrow left",
          appearance: "basic",
          "aria-label": "Back",
          title: "Back",
          onClick: core.pressed(this, () => core.steps(this, function* () { yield this.close() })),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        }),
        h("ui-header", { size: "large" }, () => this.title)
      ),
      h("ui-stack", { direction: "horizontal", wrap: true, align: "start", spacing: "md" },
        h("ui-image", { src: () => this.coverI, alt: "", size: "small" }),
        h("ui-stack", { spacing: "sm" },
          h("ui-text",
            "First published in ",
            () => this.firstPublishYear,
            " · ",
            () => this.editionCount,
            " editions"
          ),
          () => this.drawWriting()
        )
      ),
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "medium" }, "Editions"),
        () => core.drawRead(() => this.editions, (edition) => core.drawThing(edition), {
          waitingSay: () => "Asking Open Library for its editions",
          none: () => h("ui-text", { part: "page" }, "No editions listed."),
          paging: () => "pages",
          items: () => h("ui-cards", { columns: "4", doubling: true, stackable: true, part: "page" })
        })
      )
    )
  }

  drawWriting() { return core.drawWaiting(() => {
    if (this.writer) return this.writer.drawCard()
    core.readRider("waiting", () => h("ui-loader", { visible: true, inline: true, text: true, part: "writing" },
      "Asking Open Library who wrote it"
    ))
    core.readRider("failed", () => h("ui-text", { part: "writing" }, "Open Library can't say who wrote it just now."))
  }) }

  static savedIn = {
    place: "@spell/examples/PublicServers#open_library",
    collection: "books",
    times: ["created", "modified"]
  }

  // - it lives in open library
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 1308, end: 1332 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in open library
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 1308, end: 1332 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}
core.describeAction(Book, "open", { title: "Open It", undoneAs: "Open It" })
core.describeAction(Book, "close", { title: "Close It", undoneAs: "Close It" })

export class Author extends Thing {
  // - its "links" is a list of links
  static { this.declareProp("links", { itemType: "Link", init: () => new List({ instanceType: "Link" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2442, end: 2472 } }) }
  get links() { return this.getProp("links") }
  set links(value) { this.setProp("links", value) }

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", declaredAt: { path: "/OpenLibrary.api.spell", start: 2474, end: 2494 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "key" is text
  static { this.declareProp("key", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2496, end: 2513 } }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2515, end: 2533 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "source records" is a list of text
  static { this.declareProp("sourceRecords", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2535, end: 2573 } }) }
  get sourceRecords() { return this.getProp("sourceRecords") }
  set sourceRecords(value) { this.setProp("sourceRecords", value) }

  // - its "birth date" is text
  static { this.declareProp("birthDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2575, end: 2599 } }) }
  get birthDate() { return this.getProp("birthDate") }
  set birthDate(value) { this.setProp("birthDate", value) }

  // - its "bio" is text
  static { this.declareProp("bio", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2601, end: 2618 } }) }
  get bio() { return this.getProp("bio") }
  set bio(value) { this.setProp("bio", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2620, end: 2639 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "alternate names" is a list of text
  static { this.declareProp("alternateNames", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2641, end: 2680 } }) }
  get alternateNames() { return this.getProp("alternateNames") }
  set alternateNames(value) { this.setProp("alternateNames", value) }

  // - its "remote ids" is a remote id
  static { this.declareProp("remoteIds", { type: "RemoteId", declaredAt: { path: "/OpenLibrary.api.spell", start: 2682, end: 2713 } }) }
  get remoteIds() { return this.getProp("remoteIds") }
  set remoteIds(value) { this.setProp("remoteIds", value) }

  // - its "photos" is a list of numbers
  static { this.declareProp("photos", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2715, end: 2748 } }) }
  get photos() { return this.getProp("photos") }
  set photos(value) { this.setProp("photos", value) }

  // - its "death date" is text
  static { this.declareProp("deathDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2750, end: 2774 } }) }
  get deathDate() { return this.getProp("deathDate") }
  set deathDate(value) { this.setProp("deathDate", value) }

  // - its "personal name" is text
  static { this.declareProp("personalName", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2776, end: 2803 } }) }
  get personalName() { return this.getProp("personalName") }
  set personalName(value) { this.setProp("personalName", value) }

  // - its "latest revision" is a number
  static { this.declareProp("latestRevision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 2805, end: 2838 } }) }
  get latestRevision() { return this.getProp("latestRevision") }
  set latestRevision(value) { this.setProp("latestRevision", value) }

  // - its "revision" is a number
  static { this.declareProp("revision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 2840, end: 2866 } }) }
  get revision() { return this.getProp("revision") }
  set revision(value) { this.setProp("revision", value) }

  // - its "created" is a created
  static { this.declareProp("created", { type: "Created", declaredAt: { path: "/OpenLibrary.api.spell", start: 2868, end: 2894 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - its "last modified" is a last modified
  static { this.declareProp("lastModified", { type: "LastModified", declaredAt: { path: "/OpenLibrary.api.spell", start: 2896, end: 2934 } }) }
  get lastModified() { return this.getProp("lastModified") }
  set lastModified(value) { this.setProp("lastModified", value) }

  drawCard() {
    return h("ui-card", { part: "card" },
      h("ui-content",
        h("ui-header", () => this.name),
        h("ui-meta", "Born ", () => this.birthDate),
        h("ui-description", () => this.bio)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#open_library",
    collection: "authors",
    times: ["modified"]
  }

  // - it is loaded from "/authors/{name}.json"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 2400, end: 2440 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Edition extends Thing {
  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", declaredAt: { path: "/OpenLibrary.api.spell", start: 3001, end: 3021 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3023, end: 3042 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "authors" is a list of edition authors
  static { this.declareProp("authors", { itemType: "EditionAuthor", init: () => new List({ instanceType: "EditionAuthor" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3044, end: 3086 } }) }
  get authors() { return this.getProp("authors") }
  set authors(value) { this.setProp("authors", value) }

  // - its "publish date" is text
  static { this.declareProp("publishDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3088, end: 3114 } }) }
  get publishDate() { return this.getProp("publishDate") }
  set publishDate(value) { this.setProp("publishDate", value) }

  // - its "source records" is a list of text
  static { this.declareProp("sourceRecords", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3116, end: 3154 } }) }
  get sourceRecords() { return this.getProp("sourceRecords") }
  set sourceRecords(value) { this.setProp("sourceRecords", value) }

  // - its "number of pages" is a number
  static { this.declareProp("numberOfPages", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3156, end: 3189 } }) }
  get numberOfPages() { return this.getProp("numberOfPages") }
  set numberOfPages(value) { this.setProp("numberOfPages", value) }

  // - its "publishers" is a list of text
  static { this.declareProp("publishers", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3191, end: 3225 } }) }
  get publishers() { return this.getProp("publishers") }
  set publishers(value) { this.setProp("publishers", value) }

  // - its "physical format" is text
  static { this.declareProp("physicalFormat", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3227, end: 3256 } }) }
  get physicalFormat() { return this.getProp("physicalFormat") }
  set physicalFormat(value) { this.setProp("physicalFormat", value) }

  // - its "notes" is a note
  static { this.declareProp("notes", { type: "Note", declaredAt: { path: "/OpenLibrary.api.spell", start: 3258, end: 3279 } }) }
  get notes() { return this.getProp("notes") }
  set notes(value) { this.setProp("notes", value) }

  // - its "full title" is text
  static { this.declareProp("fullTitle", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3281, end: 3305 } }) }
  get fullTitle() { return this.getProp("fullTitle") }
  set fullTitle(value) { this.setProp("fullTitle", value) }

  // - its "covers" is a list of numbers
  static { this.declareProp("covers", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3307, end: 3340 } }) }
  get covers() { return this.getProp("covers") }
  set covers(value) { this.setProp("covers", value) }

  // - its "works" is a list of works
  static { this.declareProp("works", { itemType: "Work", init: () => new List({ instanceType: "Work" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3342, end: 3372 } }) }
  get works() { return this.getProp("works") }
  set works(value) { this.setProp("works", value) }

  // - its "key" is text
  static { this.declareProp("key", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3374, end: 3391 } }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }

  // - its "local id" is a list of text
  static { this.declareProp("localId", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3393, end: 3425 } }) }
  get localId() { return this.getProp("localId") }
  set localId(value) { this.setProp("localId", value) }

  // - its "latest revision" is a number
  static { this.declareProp("latestRevision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3427, end: 3460 } }) }
  get latestRevision() { return this.getProp("latestRevision") }
  set latestRevision(value) { this.setProp("latestRevision", value) }

  // - its "revision" is a number
  static { this.declareProp("revision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3462, end: 3488 } }) }
  get revision() { return this.getProp("revision") }
  set revision(value) { this.setProp("revision", value) }

  // - its "created" is a created
  static { this.declareProp("created", { type: "Created", declaredAt: { path: "/OpenLibrary.api.spell", start: 3490, end: 3516 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - its "last modified" is a last modified
  static { this.declareProp("lastModified", { type: "LastModified", declaredAt: { path: "/OpenLibrary.api.spell", start: 3518, end: 3556 } }) }
  get lastModified() { return this.getProp("lastModified") }
  set lastModified(value) { this.setProp("lastModified", value) }

  draw() {
    return h("ui-card",
      h("ui-content",
        h("ui-header", () => this.title),
        h("ui-meta", () => this.publishDate, " · ", () => core.getItemAt(this.publishers, 0))
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#open_library",
    collection: "editions",
    times: ["modified"]
  }

  // - it is loaded from "/books/{name}.json"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 2961, end: 2999 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Link extends Thing {
  // - its "title" is text
  static { this.declareProp("title", { type: "text" }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text" }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }
}

export class Type extends Thing {
  // - its "key" is text
  static { this.declareProp("key", { type: "text" }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }
}

export class RemoteId extends Thing {
  // - its "viaf" is a number
  static { this.declareProp("viaf", { type: "number" }) }
  get viaf() { return this.getProp("viaf") }
  set viaf(value) { this.setProp("viaf", value) }

  // - its "wikidata" is text
  static { this.declareProp("wikidata", { type: "text" }) }
  get wikidata() { return this.getProp("wikidata") }
  set wikidata(value) { this.setProp("wikidata", value) }

  // - its "isni" is a number
  static { this.declareProp("isni", { type: "number" }) }
  get isni() { return this.getProp("isni") }
  set isni(value) { this.setProp("isni", value) }

  // - its "amazon" is text
  static { this.declareProp("amazon", { type: "text" }) }
  get amazon() { return this.getProp("amazon") }
  set amazon(value) { this.setProp("amazon", value) }

  // - its "bookbrainz" is text
  static { this.declareProp("bookbrainz", { type: "text" }) }
  get bookbrainz() { return this.getProp("bookbrainz") }
  set bookbrainz(value) { this.setProp("bookbrainz", value) }

  // - its "goodreads" is a number
  static { this.declareProp("goodreads", { type: "number" }) }
  get goodreads() { return this.getProp("goodreads") }
  set goodreads(value) { this.setProp("goodreads", value) }

  // - its "gnd" is a number
  static { this.declareProp("gnd", { type: "number" }) }
  get gnd() { return this.getProp("gnd") }
  set gnd(value) { this.setProp("gnd", value) }

  // - its "imdb" is text
  static { this.declareProp("imdb", { type: "text" }) }
  get imdb() { return this.getProp("imdb") }
  set imdb(value) { this.setProp("imdb", value) }

  // - its "lc naf" is text
  static { this.declareProp("lcNaf", { type: "text" }) }
  get lcNaf() { return this.getProp("lcNaf") }
  set lcNaf(value) { this.setProp("lcNaf", value) }

  // - its "librarything" is text
  static { this.declareProp("librarything", { type: "text" }) }
  get librarything() { return this.getProp("librarything") }
  set librarything(value) { this.setProp("librarything", value) }

  // - its "musicbrainz" is text
  static { this.declareProp("musicbrainz", { type: "text" }) }
  get musicbrainz() { return this.getProp("musicbrainz") }
  set musicbrainz(value) { this.setProp("musicbrainz", value) }

  // - its "storygraph" is text
  static { this.declareProp("storygraph", { type: "text" }) }
  get storygraph() { return this.getProp("storygraph") }
  set storygraph(value) { this.setProp("storygraph", value) }

  // - its "inventaire" is text
  static { this.declareProp("inventaire", { type: "text" }) }
  get inventaire() { return this.getProp("inventaire") }
  set inventaire(value) { this.setProp("inventaire", value) }

  // - its "librivox" is a number
  static { this.declareProp("librivox", { type: "number" }) }
  get librivox() { return this.getProp("librivox") }
  set librivox(value) { this.setProp("librivox", value) }

  // - its "project gutenberg" is a number
  static { this.declareProp("projectGutenberg", { type: "number" }) }
  get projectGutenberg() { return this.getProp("projectGutenberg") }
  set projectGutenberg(value) { this.setProp("projectGutenberg", value) }

  // - its "opac sbn" is text
  static { this.declareProp("opacSbn", { type: "text" }) }
  get opacSbn() { return this.getProp("opacSbn") }
  set opacSbn(value) { this.setProp("opacSbn", value) }
}

export class Created extends Thing {
  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "value" is a date
  static { this.declareProp("value", { type: "date" }) }
  get value() { return this.getProp("value") }
  set value(value) { this.setProp("value", value) }
}

export class LastModified extends Thing {
  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "value" is a date
  static { this.declareProp("value", { type: "date" }) }
  get value() { return this.getProp("value") }
  set value(value) { this.setProp("value", value) }
}

export class EditionAuthor extends Thing {
  // - its "key" is text
  static { this.declareProp("key", { type: "text" }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }
}

export class Note extends Thing {
  // - its "type" is text
  static { this.declareProp("type", { type: "text" }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "value" is text
  static { this.declareProp("value", { type: "text" }) }
  get value() { return this.getProp("value") }
  set value(value) { this.setProp("value", value) }
}

export class Work extends Thing {
  // - its "key" is text
  static { this.declareProp("key", { type: "text" }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }
}

export class OpenLibrary extends Place {}
export const openLibrary = core.place(new OpenLibrary(), {
  name: "@spell/examples/PublicServers#open_library",
  kind: "web server",
  at: "https://openlibrary.org",
  idColumn: "key",
  rowsIn: "docs",
  checkedEvery: 30,
  namesLike: "author_key",
  searches: { param: "q", fields: ["titles"] },
  listsUnder: { books: { editions: "{id}/editions.json" } },
  collections: {
    books: {
      at: "/search.json",
      searchedOnly: true,
      pictures: { coverI: "https://covers.openlibrary.org/b/id/{id}-M.jpg" }
    },
    authors: { at: "/authors/{id}.json" },
    editions: { at: "/books/{id}.json" }
  }
})

// -----------
core.heading("Open Library")
//////////////////
// ## Open Library
//////////////////
// Books by what they're called, who wrote them, and their covers.
// Every thing it shows is in OpenLibrary.api.spell, as `spell place ingest` wrote it;  each type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// Open Library has no list of every book, only a search:  so the page always searches, for what's typed.

export class OpenLibraryPage extends Thing {
  // - its "search" is text
  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  // - its "showing" is a book
  static { this.declareProp("showing", { type: "Book", link: true }) }
  get showing() { return core.linked(this, "showing", Book) }
  set showing(value) { this.setProp("showing", value) }

  create() {
    this.search = "dune"
  }

  /** What the search finds:  Open Library looks, by the title, and gives back the first hundred */
  static { this.declareProp("found", { declaredAt: { path: "/OpenLibrary.spell", start: 543, end: 604 }, readsFrom: ["@spell/examples/PublicServers#open_library"] }) }
  get found() { return core.waitedValue(this, "found", () => core.waitedSteps(this, function* () {
    return core.filter(yield core.savedThings(Book, { search: { title: this.search } }, "looks through"), (book) => core.includes(book.title, this.search))
  }), () => [this.search]) }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-form", { "prop:value": this },
        h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between", spacing: "sm" },
          h("ui-header", { size: "large" }, "Books, from Open Library"),
          h("ui-search", {
            name: "search",
            parameter: "book",
            icon: "search",
            placeholder: "A book, by its title",
            "aria-label": "Search Open Library"
          })
        )
      ),
      () => this.drawShelf(),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://openlibrary.org/developers/api" }, "Open Library's API"),
        ", asked for as you look;  its covers from its covers server."
      )
    )
  }

  drawShelf() { return core.drawWaiting(() => {
    // A book's own page, while one is open;  else what the search finds
    if (this.showing) return this.showing.drawPage()
    else return this.drawBookList()
  }) }

  drawBookList() {
    return core.drawRead(() => core.drawnValue(this, "found", () => this.found), (book) => core.drawThing(book), {
      waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "book_list" }, "Asking Open Library"),
      none: () => h("ui-text", { part: "book_list" }, "No book is called that."),
      failedSay: () => "Open Library can't be reached just now.",
      paging: () => "pages",
      items: () => h("ui-cards", { columns: "5", doubling: true, part: "book_list" })
    })
  }
}

core.heading("A book")
////////////
// ## A book
////////////
// Its cover, its title and who wrote it:  on its card, every name the search gave;  on its own page, its first author, read from their own record.

core.heading("An edition")
////////////////
// ## An edition
////////////////
// One printing of a book:  read from the book's own list of editions, when its page is open.

core.heading("Who wrote it")
//# Who wrote it

// -----------
core.heading("JSONPlaceholder:  posts and their comments, people, and their todos, on a server for practice")
///////////////////////////////////////////////////////////////////////////////////////////////////
// ## JSONPlaceholder:  posts and their comments, people, and their todos, on a server for practice
///////////////////////////////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in JSONPlaceholder.spell.
// `jsonplaceholder` is what this wrote, from looking at the server:
//   spell place ingest https://jsonplaceholder.typicode.com --into JSONPlaceholder.api.spell --name jsonplaceholder
//     --no-ai --try-writes --collections "posts=/posts,comments=/comments,users=/users,todos=/todos"
// `spell place update JSONPlaceholder.api.spell` looks again, and changes only this file and JSONPlaceholder.api.json5.
// It takes adding, changing and deleting, and answers as if each was saved, but keeps nothing:
// what you add is gone when it's read again (JSONPlaceholder.api.json5, its "write").

export class Post extends Thing {
  // - its "user id" is a number
  static { this.declareProp("userId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 980, end: 1005 } }) }
  get userId() { return this.getProp("userId") }
  set userId(value) { this.setProp("userId", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1007, end: 1026 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1028, end: 1046 } }) }
  get body() { return this.getProp("body") }
  set body(value) { this.setProp("body", value) }

  // - its "comments" is a list of comments, loaded from "/posts/{id}/comments"
  static { this.declareProp("comments", { itemType: "Comment", init: () => new List({ instanceType: "Comment" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1048, end: 1120 } }) }
  get comments() { return core.linked(this, "comments", Comment) }
  set comments(value) { this.setProp("comments", value) }

  draw() {
    return [
      h("ui-header", { size: "small" }, () => this.title),
      h("ui-text", () => this.body),
      core.drawRead(() => this.comments, (comment) => core.drawThing(comment), { waiting: () => h("ui-loader", { visible: true, inline: true, text: true }, "Asking for its comments") })
    ]
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#jsonplaceholder",
    collection: "posts",
    times: ["created", "modified"]
  }

  // - it is loaded from "/posts"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 952, end: 978 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/posts"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 952, end: 978 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Comment extends Thing {
  // - its "post id" is a number
  static { this.declareProp("postId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1177, end: 1202 } }) }
  get postId() { return this.getProp("postId") }
  set postId(value) { this.setProp("postId", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1204, end: 1222 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1224, end: 1243 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1245, end: 1263 } }) }
  get body() { return this.getProp("body") }
  set body(value) { this.setProp("body", value) }

  draw() {
    return h("ui-comment",
      h("ui-content",
        h("ui-author", () => this.email),
        h("ui-description", () => this.body)
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#jsonplaceholder",
    collection: "comments",
    times: ["created", "modified"]
  }

  // - it is loaded from "/comments"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1146, end: 1175 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/comments"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1146, end: 1175 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class JsonplaceholderUser extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1330, end: 1348 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "username" is text
  static { this.declareProp("username", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1350, end: 1372 } }) }
  get username() { return this.getProp("username") }
  set username(value) { this.setProp("username", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1374, end: 1393 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "address" is an address
  static { this.declareProp("address", { type: "Address", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1395, end: 1422 } }) }
  get address() { return this.getProp("address") }
  set address(value) { this.setProp("address", value) }

  // - its "phone" is text
  static { this.declareProp("phone", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1424, end: 1443 } }) }
  get phone() { return this.getProp("phone") }
  set phone(value) { this.setProp("phone", value) }

  // - its "website" is text
  static { this.declareProp("website", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1445, end: 1466 } }) }
  get website() { return this.getProp("website") }
  set website(value) { this.setProp("website", value) }

  // - its "company" is a company
  static { this.declareProp("company", { type: "Company", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1468, end: 1494 } }) }
  get company() { return this.getProp("company") }
  set company(value) { this.setProp("company", value) }

  // - its "posts" is a list of posts, loaded from "/users/{id}/posts"
  static { this.declareProp("posts", { itemType: "Post", init: () => new List({ instanceType: "Post" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1496, end: 1559 } }) }
  get posts() { return core.linked(this, "posts", Post) }
  set posts(value) { this.setProp("posts", value) }

  // - its "todos" is a list of todos, loaded from "/users/{id}/todos"
  static { this.declareProp("todos", { itemType: "Todo", init: () => new List({ instanceType: "Todo" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1561, end: 1624 } }) }
  get todos() { return core.linked(this, "todos", Todo) }
  set todos(value) { this.setProp("todos", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#jsonplaceholder",
    collection: "jsonplaceholder_users",
    times: ["created", "modified"]
  }

  // - it is loaded from "/users"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1302, end: 1328 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/users"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1302, end: 1328 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Todo extends Thing {
  // - its "user id" is a number
  static { this.declareProp("userId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1698, end: 1723 } }) }
  get userId() { return this.getProp("userId") }
  set userId(value) { this.setProp("userId", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1725, end: 1744 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "completed" is yes or no
  static { this.declareProp("completed", { type: "choice", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1746, end: 1774 } }) }
  get completed() { return this.getProp("completed") }
  set completed(value) { this.setProp("completed", value) }

  draw() {
    return h("ui-form", { "prop:value": this },
      h("ui-stack", { direction: "horizontal", align: "center", justify: "between", spacing: "sm" },
        h("ui-checkbox", { name: "completed", label: () => this.title }),
        h("ui-button", {
          icon: "close",
          size: "mini",
          appearance: "transparent",
          "aria-label": "Remove",
          title: "Remove",
          onClick: core.pressed(this, () => core.removeSaved(this)),
          style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
        })
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#jsonplaceholder",
    collection: "todos",
    times: ["created", "modified"]
  }

  // - it is loaded from "/todos"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1647, end: 1673 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/todos"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1647, end: 1673 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Address extends Thing {
  // - its "street" is text
  static { this.declareProp("street", { type: "text" }) }
  get street() { return this.getProp("street") }
  set street(value) { this.setProp("street", value) }

  // - its "suite" is text
  static { this.declareProp("suite", { type: "text" }) }
  get suite() { return this.getProp("suite") }
  set suite(value) { this.setProp("suite", value) }

  // - its "city" is text
  static { this.declareProp("city", { type: "text" }) }
  get city() { return this.getProp("city") }
  set city(value) { this.setProp("city", value) }

  // - its "zipcode" is text
  static { this.declareProp("zipcode", { type: "text" }) }
  get zipcode() { return this.getProp("zipcode") }
  set zipcode(value) { this.setProp("zipcode", value) }

  // - its "geo" is a geo
  static { this.declareProp("geo", { type: "Geo" }) }
  get geo() { return this.getProp("geo") }
  set geo(value) { this.setProp("geo", value) }
}

export class Geo extends Thing {
  // - its "lat" is a number
  static { this.declareProp("lat", { type: "number" }) }
  get lat() { return this.getProp("lat") }
  set lat(value) { this.setProp("lat", value) }

  // - its "lng" is a number
  static { this.declareProp("lng", { type: "number" }) }
  get lng() { return this.getProp("lng") }
  set lng(value) { this.setProp("lng", value) }
}

export class Company extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "catch phrase" is text
  static { this.declareProp("catchPhrase", { type: "text" }) }
  get catchPhrase() { return this.getProp("catchPhrase") }
  set catchPhrase(value) { this.setProp("catchPhrase", value) }

  // - its "bs" is text
  static { this.declareProp("bs", { type: "text" }) }
  get bs() { return this.getProp("bs") }
  set bs(value) { this.setProp("bs", value) }
}

export class Jsonplaceholder extends Place {}
export const jsonplaceholder = core.place(new Jsonplaceholder(), {
  name: "@spell/examples/PublicServers#jsonplaceholder",
  kind: "web server",
  at: "https://jsonplaceholder.typicode.com",
  checkedEvery: 30,
  searches: { param: "q", fields: ["names", "titles"] },
  listsUnder: { posts: { comments: "/posts/{id}/comments" }, jsonplaceholderUsers: { posts: "/users/{id}/posts", todos: "/users/{id}/todos" } },
  collections: {
    posts: { at: "/posts" },
    comments: { at: "/comments" },
    jsonplaceholderUsers: { at: "/users" },
    todos: { filters: ["userId"], at: "/todos" }
  }
})

// -----------
core.heading("JSONPlaceholder")
/////////////////////
// ## JSONPlaceholder
/////////////////////
// A server for practice:  someone's todos to tick, add and remove, and posts with their comments.
// Every thing it shows is in JSONPlaceholder.api.spell, as `spell place ingest` wrote it;  each type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// It answers each change as if it saved it, and keeps nothing:  what you add here is gone when it's asked again.

export class JsonplaceholderPage extends Thing {
  // "new todo" is a new todo with user id = 1
  static { this.declareProp("newTodo", { init: () => new Todo({ userId: 1 }), early: true }) }
  get newTodo() { return core.linked(this, "newTodo", Todo) }
  set newTodo(value) { this.setProp("newTodo", value) }

  /** Whose todos and posts these are:  the first person it has */
  static { this.declareProp("person", { declaredAt: { path: "/JSONPlaceholder.spell", start: 525, end: 579 }, readsFrom: ["@spell/examples/PublicServers#jsonplaceholder"] }) }
  get person() { return core.waitedValue(this, "person", () => core.waitedSteps(this, function* () {
    return yield core.savedThingWithId(JsonplaceholderUser, 1)
  })) }

  /** Theirs, from every todo */
  static { this.declareProp("todos", { declaredAt: { path: "/JSONPlaceholder.spell", start: 644, end: 692 }, readsFrom: ["@spell/examples/PublicServers#jsonplaceholder"] }) }
  get todos() { return core.waitedValue(this, "todos", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(Todo, { filter: { userId: 1 } }, how)
  })) }

  addTheNewTodo() {
    return core.steps(this, function* addTheNewTodo() {
      core.saveThing(yield core.answerOf(this, "newTodo"))
      this.newTodo = new Todo({ userId: 1 })
    })
  }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "large" }, "Practice, on JSONPlaceholder"),
        h("ui-text", { color: "grey" },
          "Tick a todo, add one, remove one:  each goes to the server, which answers as if it saved it, and keeps nothing."
        )
      ),
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "medium" }, "Their todos"),
        () => this.drawChecklist()
      ),
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "medium" }, "What they wrote"),
        () => this.drawPostList()
      ),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://jsonplaceholder.typicode.com" }, "JSONPlaceholder"),
        ", asked for as you look."
      )
    )
  }

  drawChecklist() {
    return () => core.drawLooking("", () => h("ui-stack", { spacing: "sm", part: "checklist" },
      () => core.drawWaiting(() => h("ui-form", { "prop:value": () => this.newTodo },
        h("ui-input", {
          name: "title",
          placeholder: "Water the plants",
          "aria-label": "Something to do",
          fluid: true,
          action: true
        },
          () => core.drawWaiting(() => h("ui-button", {
            slot: "action",
            color: "primary",
            disabled: () => this.newTodo.title === "",
            onClick: core.pressed(this, () => core.steps(this, function* () { yield this.addTheNewTodo() })),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Add"), "ui-button")
        )
      ), "ui-form"),
      () => this.drawTodoList()
    ), true, { failed: (error) => ["JSONPlaceholder can't be reached just now."] })
  }

  drawTodoList() {
    return core.drawRead(() => core.drawnValue(this, "todos", () => this.todos), (todo) => core.drawThing(todo), { waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "todo_list" },
      "Asking JSONPlaceholder"
    ), failedSay: () => "JSONPlaceholder can't be reached just now." })
  }

  drawPostList() {
    return core.drawRead(() => this.person?.posts, (post) => core.drawThing(post), { waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "post_list" },
      "Asking JSONPlaceholder"
    ), failedSay: () => "JSONPlaceholder can't be reached just now." })
  }
}
core.describeAction(JsonplaceholderPage, "addTheNewTodo", { title: "Add the New Todo", undoneAs: "Add the New Todo" })

core.heading("A todo")
////////////
// ## A todo
////////////
// Ticked as it's done;  each tick, and each removal, goes to the server at once.

core.heading("A post")
////////////
// ## A post
////////////
// Its title, what it says, and its comments:  read from the post's own address, the first time it's drawn.

// Each comment, as Spell UI draws one:  named in full, `<ui-comment>`.

// -----------
core.heading("Open-Meteo:  the weather to come, hour by hour, for anywhere on Earth")
///////////////////////////////////////////////////////////////////////////
// ## Open-Meteo:  the weather to come, hour by hour, for anywhere on Earth
///////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in OpenMeteo.spell.
// `open meteo` is what this wrote, from looking at the server:
//   spell place ingest https://api.open-meteo.com --into OpenMeteo.api.spell --name "open meteo" --no-ai
//     --collections "forecasts=/v1/forecast?latitude=52.52&longitude=13.41&hourly=temperature_2m,precipitation,wind_speed_10m&timezone=auto&forecast_days=2"
// `spell place update OpenMeteo.api.spell` looks again, and changes only this file and OpenMeteo.api.json5.
// It has no list of forecasts:  each is asked for by where it's for, `every forecast where its latitude is ... and its longitude is ...`.
// Its hours come as lists side by side, one of times and one of each measure:  each hour is read as one of each.
// Each measure is in the unit its answer names, and shows in the reader's own:  a temperature in °F in the US.

export class Forecast extends Thing {
  // - its "latitude" is a number
  static { this.declareProp("latitude", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1239, end: 1265 } }) }
  get latitude() { return this.getProp("latitude") }
  set latitude(value) { this.setProp("latitude", value) }

  // - its "longitude" is a number
  static { this.declareProp("longitude", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1267, end: 1294 } }) }
  get longitude() { return this.getProp("longitude") }
  set longitude(value) { this.setProp("longitude", value) }

  // - its "generationtime ms" is a number
  static { this.declareProp("generationtimeMs", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1296, end: 1331 } }) }
  get generationtimeMs() { return this.getProp("generationtimeMs") }
  set generationtimeMs(value) { this.setProp("generationtimeMs", value) }

  // - its "utc offset seconds" is a number
  static { this.declareProp("utcOffsetSeconds", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1333, end: 1369 } }) }
  get utcOffsetSeconds() { return this.getProp("utcOffsetSeconds") }
  set utcOffsetSeconds(value) { this.setProp("utcOffsetSeconds", value) }

  // - its "timezone" is text
  static { this.declareProp("timezone", { type: "text", declaredAt: { path: "/OpenMeteo.api.spell", start: 1371, end: 1393 } }) }
  get timezone() { return this.getProp("timezone") }
  set timezone(value) { this.setProp("timezone", value) }

  // - its "timezone abbreviation" is text
  static { this.declareProp("timezoneAbbreviation", { type: "text", declaredAt: { path: "/OpenMeteo.api.spell", start: 1395, end: 1430 } }) }
  get timezoneAbbreviation() { return this.getProp("timezoneAbbreviation") }
  set timezoneAbbreviation(value) { this.setProp("timezoneAbbreviation", value) }

  // - its "elevation" is a number
  static { this.declareProp("elevation", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1432, end: 1459 } }) }
  get elevation() { return this.getProp("elevation") }
  set elevation(value) { this.setProp("elevation", value) }

  // - its "hours" is a list of hours, stored as "hourly"
  static { this.declareProp("hours", { itemType: "Hour", storedAs: "hourly", init: () => new List({ instanceType: "Hour" }), declaredAt: { path: "/OpenMeteo.api.spell", start: 1461, end: 1511 } }) }
  get hours() { return this.getProp("hours") }
  set hours(value) { this.setProp("hours", value) }

  drawHourTable() {
    return core.drawRead(() => this.hours, (hour) => [
      h("ui-cell", { "data-column": "Day" },
        () => core.drawIf(() => core.hourOf(hour.time) === 0, () => [() => core.dateShown(hour.time)])
      ),
      h("ui-cell", { "data-column": "Hour", align: "right" }, () => core.hourOf(hour.time), ":00"),
      h("ui-cell", { "data-column": "Temperature", align: "right" },
        () => core.measureShown(hour.temperature, "Temperature", "celsius")
      ),
      h("ui-cell", { "data-column": "Rain", align: "right" },
        () => core.measureShown(hour.precipitation, "Length", "millimeter")
      ),
      h("ui-cell", { "data-column": "Wind", align: "right" },
        () => core.measureShown(hour.windSpeed, "Speed", "kilometerPerHour")
      )
    ], { items: () => h("ui-table", {
      appearance: "very-basic",
      padding: "compact",
      collapsing: true,
      unstackable: true,
      part: "hour_table"
    }, h("ui-row")) })
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#open_meteo",
    collection: "forecasts",
    times: ["created", "modified"]
  }

  // - it is loaded from "/v1/forecast?hourly=temperature_2m,precipitation,wind_speed_10m&timezone=auto&forecast_days=2"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/OpenMeteo.api.spell", start: 1124, end: 1237 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/v1/forecast?hourly=temperature_2m,precipitation,wind_speed_10m&timezone=auto&forecast_days=2"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenMeteo.api.spell", start: 1124, end: 1237 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Hour extends Thing {
  // - its "time" is a date
  static { this.declareProp("time", { type: "date" }) }
  get time() { return this.getProp("time") }
  set time(value) { this.setProp("time", value) }

  // - its "temperature" is a temperature in °C, stored as "temperature_2m"
  static { this.declareProp("temperature", { type: "number", storedAs: "temperature_2m" }) }
  get temperature() { return this.getProp("temperature") }
  set temperature(value) { this.setProp("temperature", value) }

  // - its "precipitation" is a length in mm
  static { this.declareProp("precipitation", { type: "number" }) }
  get precipitation() { return this.getProp("precipitation") }
  set precipitation(value) { this.setProp("precipitation", value) }

  // - its "wind speed" is a speed in km/h, stored as "wind_speed_10m"
  static { this.declareProp("windSpeed", { type: "number", storedAs: "wind_speed_10m" }) }
  get windSpeed() { return this.getProp("windSpeed") }
  set windSpeed(value) { this.setProp("windSpeed", value) }
}

export class OpenMeteo extends Place {}
export const openMeteo = core.place(new OpenMeteo(), {
  name: "@spell/examples/PublicServers#open_meteo",
  kind: "web server",
  at: "https://api.open-meteo.com",
  checkedEvery: 30,
  namesLike: "generationtime_ms",
  collections: { forecasts: { at: "/v1/forecast?hourly=temperature_2m,precipitation,wind_speed_10m&timezone=auto&forecast_days=2", askedBy: ["latitude", "longitude"] } }
})

// -----------
core.heading("Open-Meteo")
////////////////
// ## Open-Meteo
////////////////
// The weather to come, hour by hour, today and tomorrow, for a few cities.
// Every thing it shows is in OpenMeteo.api.spell, as `spell place ingest` wrote it;  each type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// Open-Meteo has no list of forecasts:  each is asked for by a latitude and a longitude, so the page always says both.

export class OpenMeteoPage extends Thing {
  // - its "cities" is a list of cities
  static { this.declareProp("cities", { itemType: "City", init: () => new List({ instanceType: "City" }) }) }
  get cities() { return this.getProp("cities") }
  set cities(value) { this.setProp("cities", value) }

  // - its "city" is a city
  static { this.declareProp("city", { type: "City" }) }
  get city() { return this.getProp("city") }
  set city(value) { this.setProp("city", value) }

  create() {
    core.append(this.cities, new City({
      name: "Berlin",
      latitude: 52.52,
      longitude: 13.41
    }))
    core.append(this.cities, new City({
      name: "New York",
      latitude: 40.71,
      longitude: -74.01
    }))
    core.append(this.cities, new City({
      name: "Tokyo",
      latitude: 35.68,
      longitude: 139.69
    }))
    core.append(this.cities, new City({
      name: "Buenos Aires",
      latitude: -34.6,
      longitude: -58.38
    }))
    this.city = core.getItemAt(this.cities, 0)
  }

  /** The city's, from Open-Meteo:  asked for by where it is, with no list of them all */
  static { this.declareProp("forecasts", { declaredAt: { path: "/OpenMeteo.spell", start: 945, end: 1072 }, readsFrom: ["@spell/examples/PublicServers#open_meteo"] }) }
  get forecasts() { return core.waitedValue(this, "forecasts", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(Forecast, { filter: { latitude: this.city?.latitude, longitude: this.city?.longitude } }, how)
  }), () => [this.city]) }

  /** Its one forecast:  Open-Meteo answers with one, for the nearest place it has */
  static { this.declareProp("forecast", { declaredAt: { path: "/OpenMeteo.spell", start: 1160, end: 1209 }, readsFrom: ["@spell/examples/PublicServers#open_meteo"] }) }
  get forecast() {
    return core.getItemAt(this.forecasts, 0)
  }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "large" }, "The weather, from Open-Meteo"),
        h("ui-toolbar", { appearance: "secondary", "aria-label": "Cities" },
          () => core.drawItems(this.cities)
        )
      ),
      () => this.drawForecastTable(),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://open-meteo.com/en/docs" }, "Open-Meteo's API"),
        ", asked for as you look;  each measure in your own units."
      )
    )
  }

  drawForecastTable() { return core.drawWaiting(() => {
    if (this.forecast) {
      return h("ui-stack", { spacing: "sm", part: "forecast_table" },
        h("ui-text", { color: "grey" },
          "The next two days in ",
          () => core.whileWaiting(() => this.forecast.timezone),
          ", hour by hour."
        ),
        () => core.whileWaiting(() => this.forecast.drawHourTable())
      )
    }
    core.readRider("waiting", () => h("ui-loader", { visible: true, inline: true, text: true, part: "forecast_table" },
      "Asking Open-Meteo"
    ))
    core.readRider("failed", () => h("ui-text", { part: "forecast_table" }, "Open-Meteo can't be reached just now."))
  }) }
}

core.heading("A city")
////////////
// ## A city
////////////
// Where it is on Earth:  what its forecast is asked for by.

export class City extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "latitude" is a number
  static { this.declareProp("latitude", { type: "number" }) }
  get latitude() { return this.getProp("latitude") }
  set latitude(value) { this.setProp("latitude", value) }

  // - its "longitude" is a number
  static { this.declareProp("longitude", { type: "number" }) }
  get longitude() { return this.getProp("longitude") }
  set longitude(value) { this.setProp("longitude", value) }

  /** The city the weather's for */
  pick() {
    publicServers.weather.city = this
  }

  draw() {
    return h("ui-item", {
      active: () => this === publicServers.weather.city,
      onClick: core.pressed(this, () => this.pick()),
      style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
    }, () => this.name)
  }
}
core.describeAction(City, "pick", { title: "Pick It", undoneAs: "Pick It" })

core.heading("Its hours")
///////////////
// ## Its hours
///////////////
// A row an hour:  the day at midnight, the hour, and each measure, in the units the reader's region reads, °F and inches in the US.

// -----------
core.heading("The Met Museum:  every artwork in its collection, and a search of all of it")
/////////////////////////////////////////////////////////////////////////////////
// ## The Met Museum:  every artwork in its collection, and a search of all of it
/////////////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in MetMuseum.spell.
// `met museum` is what this wrote, from looking at the server:
//   spell place ingest https://collectionapi.metmuseum.org/public/collection --kind "web server" --docs https://metmuseum.github.io
//     --into MetMuseum.api.spell --name "met museum" --no-ai --collections "artworks=/v1/objects,artworks=/v1.1/search?q=sunflowers"
// `spell place update MetMuseum.api.spell` looks again, and changes only this file and MetMuseum.api.json5.
// Its list is only ids, over 500,000 of them:  each artwork is read whole from its own address, only when something reads it.
// Its search finds ids too, looking at all of each artwork, its tags too:  `every artwork matching ...`.
// It asks for 80 requests a second at most, in its docs:  a program keeps to that.
// Its search pages by "limit" and "offset", up to 500 at a time;  its list of every id takes neither, and comes whole.

export class Artwork extends Thing {
  // - its "highlight" is yes or no, stored as "isHighlight"
  static { this.declareProp("highlight", { type: "choice", storedAs: "isHighlight", declaredAt: { path: "/MetMuseum.api.spell", start: 1494, end: 1547 } }) }
  get highlight() { return this.getProp("highlight") }
  set highlight(value) { this.setProp("highlight", value) }

  // - its "accession number" is text
  static { this.declareProp("accessionNumber", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1549, end: 1579 } }) }
  get accessionNumber() { return this.getProp("accessionNumber") }
  set accessionNumber(value) { this.setProp("accessionNumber", value) }

  // - its "accession year" is a number
  static { this.declareProp("accessionYear", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 1581, end: 1613 } }) }
  get accessionYear() { return this.getProp("accessionYear") }
  set accessionYear(value) { this.setProp("accessionYear", value) }

  // - its "public domain" is yes or no, stored as "isPublicDomain"
  static { this.declareProp("publicDomain", { type: "choice", storedAs: "isPublicDomain", declaredAt: { path: "/MetMuseum.api.spell", start: 1615, end: 1675 } }) }
  get publicDomain() { return this.getProp("publicDomain") }
  set publicDomain(value) { this.setProp("publicDomain", value) }

  /** an address */
  // - its "primary image" is text
  //   -- an address
  static { this.declareProp("primaryImage", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1677, end: 1720 } }) }
  get primaryImage() { return this.getProp("primaryImage") }
  set primaryImage(value) { this.setProp("primaryImage", value) }

  /** an address */
  // - its "primary image small" is text
  //   -- an address
  static { this.declareProp("primaryImageSmall", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1722, end: 1771 } }) }
  get primaryImageSmall() { return this.getProp("primaryImageSmall") }
  set primaryImageSmall(value) { this.setProp("primaryImageSmall", value) }

  // - its "additional images" is a list of text
  static { this.declareProp("additionalImages", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/MetMuseum.api.spell", start: 1773, end: 1814 } }) }
  get additionalImages() { return this.getProp("additionalImages") }
  set additionalImages(value) { this.setProp("additionalImages", value) }

  // - its "constituents" is a list of constituents
  static { this.declareProp("constituents", { itemType: "Constituent", init: () => new List({ instanceType: "Constituent" }), declaredAt: { path: "/MetMuseum.api.spell", start: 1816, end: 1860 } }) }
  get constituents() { return this.getProp("constituents") }
  set constituents(value) { this.setProp("constituents", value) }

  // - its "department" is text
  static { this.declareProp("department", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1862, end: 1886 } }) }
  get department() { return this.getProp("department") }
  set department(value) { this.setProp("department", value) }

  // - its "object name" is text
  static { this.declareProp("objectName", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1888, end: 1913 } }) }
  get objectName() { return this.getProp("objectName") }
  set objectName(value) { this.setProp("objectName", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1915, end: 1934 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "culture" is text
  static { this.declareProp("culture", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1936, end: 1957 } }) }
  get culture() { return this.getProp("culture") }
  set culture(value) { this.setProp("culture", value) }

  // - its "period" is text
  static { this.declareProp("period", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1959, end: 1979 } }) }
  get period() { return this.getProp("period") }
  set period(value) { this.setProp("period", value) }

  // - its "dynasty" is text
  static { this.declareProp("dynasty", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1981, end: 2002 } }) }
  get dynasty() { return this.getProp("dynasty") }
  set dynasty(value) { this.setProp("dynasty", value) }

  // - its "reign" is text
  static { this.declareProp("reign", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2004, end: 2023 } }) }
  get reign() { return this.getProp("reign") }
  set reign(value) { this.setProp("reign", value) }

  // - its "portfolio" is text
  static { this.declareProp("portfolio", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2025, end: 2048 } }) }
  get portfolio() { return this.getProp("portfolio") }
  set portfolio(value) { this.setProp("portfolio", value) }

  // - its "artist role" is text
  static { this.declareProp("artistRole", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2050, end: 2075 } }) }
  get artistRole() { return this.getProp("artistRole") }
  set artistRole(value) { this.setProp("artistRole", value) }

  // - its "artist prefix" is text
  static { this.declareProp("artistPrefix", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2077, end: 2104 } }) }
  get artistPrefix() { return this.getProp("artistPrefix") }
  set artistPrefix(value) { this.setProp("artistPrefix", value) }

  // - its "artist display name" is text
  static { this.declareProp("artistDisplayName", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2106, end: 2139 } }) }
  get artistDisplayName() { return this.getProp("artistDisplayName") }
  set artistDisplayName(value) { this.setProp("artistDisplayName", value) }

  // - its "artist display bio" is text
  static { this.declareProp("artistDisplayBio", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2141, end: 2173 } }) }
  get artistDisplayBio() { return this.getProp("artistDisplayBio") }
  set artistDisplayBio(value) { this.setProp("artistDisplayBio", value) }

  // - its "artist suffix" is text
  static { this.declareProp("artistSuffix", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2175, end: 2202 } }) }
  get artistSuffix() { return this.getProp("artistSuffix") }
  set artistSuffix(value) { this.setProp("artistSuffix", value) }

  // - its "artist alpha sort" is text
  static { this.declareProp("artistAlphaSort", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2204, end: 2235 } }) }
  get artistAlphaSort() { return this.getProp("artistAlphaSort") }
  set artistAlphaSort(value) { this.setProp("artistAlphaSort", value) }

  // - its "artist nationality" is text
  static { this.declareProp("artistNationality", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2237, end: 2269 } }) }
  get artistNationality() { return this.getProp("artistNationality") }
  set artistNationality(value) { this.setProp("artistNationality", value) }

  // - its "artist begin date" is a number
  static { this.declareProp("artistBeginDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2271, end: 2306 } }) }
  get artistBeginDate() { return this.getProp("artistBeginDate") }
  set artistBeginDate(value) { this.setProp("artistBeginDate", value) }

  // - its "artist end date" is a number
  static { this.declareProp("artistEndDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2308, end: 2341 } }) }
  get artistEndDate() { return this.getProp("artistEndDate") }
  set artistEndDate(value) { this.setProp("artistEndDate", value) }

  // - its "artist gender" is text
  static { this.declareProp("artistGender", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2343, end: 2370 } }) }
  get artistGender() { return this.getProp("artistGender") }
  set artistGender(value) { this.setProp("artistGender", value) }

  /** an address */
  // - its "artist wikidata url" is text
  //   -- an address
  static { this.declareProp("artistWikidataUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2372, end: 2421 } }) }
  get artistWikidataUrl() { return this.getProp("artistWikidataUrl") }
  set artistWikidataUrl(value) { this.setProp("artistWikidataUrl", value) }

  /** an address */
  // - its "artist ulan url" is text
  //   -- an address
  static { this.declareProp("artistUlanUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2423, end: 2468 } }) }
  get artistUlanUrl() { return this.getProp("artistUlanUrl") }
  set artistUlanUrl(value) { this.setProp("artistUlanUrl", value) }

  // - its "object date" is text
  static { this.declareProp("objectDate", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2470, end: 2495 } }) }
  get objectDate() { return this.getProp("objectDate") }
  set objectDate(value) { this.setProp("objectDate", value) }

  // - its "object begin date" is a number
  static { this.declareProp("objectBeginDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2497, end: 2532 } }) }
  get objectBeginDate() { return this.getProp("objectBeginDate") }
  set objectBeginDate(value) { this.setProp("objectBeginDate", value) }

  // - its "object end date" is a number
  static { this.declareProp("objectEndDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2534, end: 2567 } }) }
  get objectEndDate() { return this.getProp("objectEndDate") }
  set objectEndDate(value) { this.setProp("objectEndDate", value) }

  // - its "medium" is text
  static { this.declareProp("medium", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2569, end: 2589 } }) }
  get medium() { return this.getProp("medium") }
  set medium(value) { this.setProp("medium", value) }

  // - its "dimensions" is text
  static { this.declareProp("dimensions", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2591, end: 2615 } }) }
  get dimensions() { return this.getProp("dimensions") }
  set dimensions(value) { this.setProp("dimensions", value) }

  // - its "measurements" is a list of measurements
  static { this.declareProp("measurements", { itemType: "Measurement", init: () => new List({ instanceType: "Measurement" }), declaredAt: { path: "/MetMuseum.api.spell", start: 2617, end: 2661 } }) }
  get measurements() { return this.getProp("measurements") }
  set measurements(value) { this.setProp("measurements", value) }

  // - its "credit line" is text
  static { this.declareProp("creditLine", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2663, end: 2688 } }) }
  get creditLine() { return this.getProp("creditLine") }
  set creditLine(value) { this.setProp("creditLine", value) }

  // - its "geography type" is text
  static { this.declareProp("geographyType", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2690, end: 2718 } }) }
  get geographyType() { return this.getProp("geographyType") }
  set geographyType(value) { this.setProp("geographyType", value) }

  // - its "city" is text
  static { this.declareProp("city", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2720, end: 2738 } }) }
  get city() { return this.getProp("city") }
  set city(value) { this.setProp("city", value) }

  // - its "state" is text
  static { this.declareProp("state", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2740, end: 2759 } }) }
  get state() { return this.getProp("state") }
  set state(value) { this.setProp("state", value) }

  // - its "county" is text
  static { this.declareProp("county", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2761, end: 2781 } }) }
  get county() { return this.getProp("county") }
  set county(value) { this.setProp("county", value) }

  // - its "country" is text
  static { this.declareProp("country", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2783, end: 2804 } }) }
  get country() { return this.getProp("country") }
  set country(value) { this.setProp("country", value) }

  // - its "region" is text
  static { this.declareProp("region", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2806, end: 2826 } }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  // - its "subregion" is text
  static { this.declareProp("subregion", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2828, end: 2851 } }) }
  get subregion() { return this.getProp("subregion") }
  set subregion(value) { this.setProp("subregion", value) }

  // - its "locale" is text
  static { this.declareProp("locale", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2853, end: 2873 } }) }
  get locale() { return this.getProp("locale") }
  set locale(value) { this.setProp("locale", value) }

  // - its "locus" is text
  static { this.declareProp("locus", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2875, end: 2894 } }) }
  get locus() { return this.getProp("locus") }
  set locus(value) { this.setProp("locus", value) }

  // - its "excavation" is text
  static { this.declareProp("excavation", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2896, end: 2920 } }) }
  get excavation() { return this.getProp("excavation") }
  set excavation(value) { this.setProp("excavation", value) }

  // - its "river" is text
  static { this.declareProp("river", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2922, end: 2941 } }) }
  get river() { return this.getProp("river") }
  set river(value) { this.setProp("river", value) }

  // - its "classification" is text
  static { this.declareProp("classification", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2943, end: 2971 } }) }
  get classification() { return this.getProp("classification") }
  set classification(value) { this.setProp("classification", value) }

  // - its "rights and reproduction" is text
  static { this.declareProp("rightsAndReproduction", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2973, end: 3010 } }) }
  get rightsAndReproduction() { return this.getProp("rightsAndReproduction") }
  set rightsAndReproduction(value) { this.setProp("rightsAndReproduction", value) }

  // - its "link resource" is text
  static { this.declareProp("linkResource", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3012, end: 3039 } }) }
  get linkResource() { return this.getProp("linkResource") }
  set linkResource(value) { this.setProp("linkResource", value) }

  // - its "metadata date" is a date
  static { this.declareProp("metadataDate", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 3041, end: 3070 } }) }
  get metadataDate() { return this.getProp("metadataDate") }
  set metadataDate(value) { this.setProp("metadataDate", value) }

  // - its "repository" is text
  static { this.declareProp("repository", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3072, end: 3096 } }) }
  get repository() { return this.getProp("repository") }
  set repository(value) { this.setProp("repository", value) }

  /** an address */
  // - its "object url" is text, stored as "objectURL"
  //   -- an address
  static { this.declareProp("objectUrl", { type: "text", storedAs: "objectURL", declaredAt: { path: "/MetMuseum.api.spell", start: 3098, end: 3161 } }) }
  get objectUrl() { return this.getProp("objectUrl") }
  set objectUrl(value) { this.setProp("objectUrl", value) }

  // - its "tags" is a list of tags
  static { this.declareProp("tags", { itemType: "Tag", init: () => new List({ instanceType: "Tag" }), declaredAt: { path: "/MetMuseum.api.spell", start: 3163, end: 3191 } }) }
  get tags() { return this.getProp("tags") }
  set tags(value) { this.setProp("tags", value) }

  /** an address */
  // - its "object wikidata url" is text
  //   -- an address
  static { this.declareProp("objectWikidataUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3193, end: 3242 } }) }
  get objectWikidataUrl() { return this.getProp("objectWikidataUrl") }
  set objectWikidataUrl(value) { this.setProp("objectWikidataUrl", value) }

  // - its "timeline work" is yes or no, stored as "isTimelineWork"
  static { this.declareProp("timelineWork", { type: "choice", storedAs: "isTimelineWork", declaredAt: { path: "/MetMuseum.api.spell", start: 3244, end: 3304 } }) }
  get timelineWork() { return this.getProp("timelineWork") }
  set timelineWork(value) { this.setProp("timelineWork", value) }

  // - its "gallery number" is a number
  static { this.declareProp("galleryNumber", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 3306, end: 3338 } }) }
  get galleryNumber() { return this.getProp("galleryNumber") }
  set galleryNumber(value) { this.setProp("galleryNumber", value) }

  draw() {
    if (this.title && this.primaryImageSmall) {
      return h("ui-shape", { class: "artwork", direction: "over", "flip-on": "click", "aria-label": () => this.title },
        h("ui-side",
          h("ui-card", { fluid: true },
            h("ui-image", { src: () => this.primaryImageSmall, alt: () => this.title }),
            h("ui-content",
              h("ui-header", () => this.title),
              h("ui-meta", () => this.artistDisplayName)
            )
          )
        ),
        h("ui-side", () => this.drawAboutCard())
      )
    } else if (this.title) return h("slot", { name: "about_card" }, () => this.drawAboutCard())
  }

  drawAboutCard() {
    // What the Met knows of it:  the back of a picture's card, or the whole card of one with no picture
    return h("ui-card", { fluid: true, part: "about_card" },
      h("ui-content",
        h("ui-header", () => this.title),
        h("ui-meta", () => this.artistDisplayName, " · ", () => this.objectDate),
        h("ui-description",
          h("ui-text", { paragraph: true }, () => this.medium),
          h("ui-text", { paragraph: true }, () => this.dimensions),
          h("ui-text", { paragraph: true, color: "grey" }, () => this.department, " · ", () => this.creditLine)
        )
      ),
      h("ui-extra",
        h("ui-link", { link: () => this.objectUrl, target: "_blank" }, "On the Met's own pages")
      )
    )
  }

  static savedIn = {
    place: "@spell/examples/PublicServers#met_museum",
    collection: "artworks",
    times: ["created", "modified"]
  }

  // - it is loaded from "/v1/objects"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 1461, end: 1492 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/v1/objects"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 1461, end: 1492 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Constituent extends Thing {
  // - its "constituent id" is a number, stored as "constituentID"
  static { this.declareProp("constituentId", { type: "number", storedAs: "constituentID" }) }
  get constituentId() { return this.getProp("constituentId") }
  set constituentId(value) { this.setProp("constituentId", value) }

  // - its "role" is text
  static { this.declareProp("role", { type: "text" }) }
  get role() { return this.getProp("role") }
  set role(value) { this.setProp("role", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  /** an address */
  // - its "constituent ulan url" is text
  //   -- an address
  static { this.declareProp("constituentUlanUrl", { type: "text" }) }
  get constituentUlanUrl() { return this.getProp("constituentUlanUrl") }
  set constituentUlanUrl(value) { this.setProp("constituentUlanUrl", value) }

  /** an address */
  // - its "constituent wikidata url" is text
  //   -- an address
  static { this.declareProp("constituentWikidataUrl", { type: "text" }) }
  get constituentWikidataUrl() { return this.getProp("constituentWikidataUrl") }
  set constituentWikidataUrl(value) { this.setProp("constituentWikidataUrl", value) }

  // - its "gender" is text
  static { this.declareProp("gender", { type: "text" }) }
  get gender() { return this.getProp("gender") }
  set gender(value) { this.setProp("gender", value) }
}

export class Measurement extends Thing {
  // - its "element name" is text
  static { this.declareProp("elementName", { type: "text" }) }
  get elementName() { return this.getProp("elementName") }
  set elementName(value) { this.setProp("elementName", value) }

  // - its "element description" is text
  static { this.declareProp("elementDescription", { type: "text" }) }
  get elementDescription() { return this.getProp("elementDescription") }
  set elementDescription(value) { this.setProp("elementDescription", value) }

  // - its "element measurements" is an element measurement
  static { this.declareProp("elementMeasurements", { type: "ElementMeasurement" }) }
  get elementMeasurements() { return this.getProp("elementMeasurements") }
  set elementMeasurements(value) { this.setProp("elementMeasurements", value) }
}

export class ElementMeasurement extends Thing {
  // - its "diameter" is a number
  static { this.declareProp("diameter", { type: "number" }) }
  get diameter() { return this.getProp("diameter") }
  set diameter(value) { this.setProp("diameter", value) }

  // - its "height" is a number
  static { this.declareProp("height", { type: "number" }) }
  get height() { return this.getProp("height") }
  set height(value) { this.setProp("height", value) }

  // - its "width" is a number
  static { this.declareProp("width", { type: "number" }) }
  get width() { return this.getProp("width") }
  set width(value) { this.setProp("width", value) }

  // - its "depth" is a number
  static { this.declareProp("depth", { type: "number" }) }
  get depth() { return this.getProp("depth") }
  set depth(value) { this.setProp("depth", value) }
}

export class Tag extends Thing {
  // - its "term" is text
  static { this.declareProp("term", { type: "text" }) }
  get term() { return this.getProp("term") }
  set term(value) { this.setProp("term", value) }

  /** an address */
  // - its "aat url" is text
  //   -- an address
  static { this.declareProp("aatUrl", { type: "text" }) }
  get aatUrl() { return this.getProp("aatUrl") }
  set aatUrl(value) { this.setProp("aatUrl", value) }

  /** an address */
  // - its "wikidata url" is text
  //   -- an address
  static { this.declareProp("wikidataUrl", { type: "text" }) }
  get wikidataUrl() { return this.getProp("wikidataUrl") }
  set wikidataUrl(value) { this.setProp("wikidataUrl", value) }
}

export class MetMuseum extends Place {}
export const metMuseum = core.place(new MetMuseum(), {
  name: "@spell/examples/PublicServers#met_museum",
  kind: "web server",
  at: "https://collectionapi.metmuseum.org/public/collection",
  idColumn: "objectID",
  rowsIn: "objectIDs",
  listsGive: ["objectID"],
  pagesByOffset: { limit: "limit", offset: "offset" },
  pageSize: 500,
  checkedEvery: 30,
  mostPerSecond: 80,
  searches: {
    param: "q",
    fields: [],
    at: "/v1.1/search"
  },
  collections: { artworks: { at: "/v1/objects" } }
})

// -----------
core.heading("The Met Museum")
////////////////////
// ## The Met Museum
////////////////////
// Artworks of the Metropolitan Museum of Art, found by what you type.
// Every thing it shows is in MetMuseum.api.spell, as `spell place ingest` wrote it;  the type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// Its search answers only ids:  each artwork is read from its own address as it's drawn, a page at a time, and no others.

export class MetMuseumPage extends Thing {
  // - its "search" is text
  static { this.declareProp("search", { type: "text" }) }
  get search() { return this.getProp("search") }
  set search(value) { this.setProp("search", value) }

  create() {
    this.search = "sunflowers"
  }

  /** What the Met finds for the search, looking at all of each artwork:  ids only, each read as it's drawn */
  static { this.declareProp("found", { declaredAt: { path: "/MetMuseum.spell", start: 538, end: 586 }, readsFrom: ["@spell/examples/PublicServers#met_museum"] }) }
  get found() { return core.waitedValue(this, "found", (how) => core.waitedSteps(this, function* () {
    return yield core.savedThings(Artwork, { search: { "*": this.search } }, how)
  }), () => [this.search]) }

  tryWords(words) {
    return core.steps(this, function* tryWords() {
      this.search = words
    })
  }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-form", { class: "find", "prop:value": this },
        h("ui-stack", { spacing: "sm" },
          h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between", spacing: "sm" },
            h("ui-header", { size: "large" }, "Artworks, from the Met"),
            h("ui-search", {
              name: "search",
              parameter: "art",
              icon: "search",
              placeholder: "A title, an artist, a subject",
              "aria-label": "Search the Met"
            })
          ),
          h("ui-toolbar", { appearance: "secondary", size: "small", "aria-label": "Try a search" },
            h("ui-text", { slot: "title", size: "small", color: "grey" }, "Try"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("sunflowers") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Sunflowers"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("van gogh") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Van Gogh"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("armor") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Armor"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("egypt") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Egypt"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("cats") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Cats"),
            h("ui-item", {
              onClick: core.pressed(this, () => core.steps(this, function* () { yield this.tryWords("hokusai") })),
              style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
            }, "Hokusai")
          )
        )
      ),
      () => core.drawRead(() => core.drawnValue(this, "found", () => this.found), (artwork) => core.drawThing(artwork), {
        waitingSay: () => "Asking the Met",
        none: () => h("ui-text", "The Met has nothing for that."),
        failedSay: () => "The Met can't be reached just now.",
        paging: () => "pages",
        items: () => h("ui-cards", { layout: "mosaic", columns: "4", doubling: true })
      }),
      h("ui-text", { class: "credits", size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://metmuseum.github.io" }, "the Met Museum's API"),
        ", each artwork asked for as it's shown.  Press a picture to turn it over."
      )
    )
  }
}
core.describeAction(MetMuseumPage, "tryWords", { title: "Try Words", undoneAs: "Try Words" })

core.heading("An artwork")
////////////////
// ## An artwork
////////////////
// A card that turns over:  its picture on the front, what the Met knows of it on the back.
// Each is read from its own address the first time it's drawn;  one the Met won't give is left out.
// Only what's in the public domain has a picture:  the rest show what the Met knows of them, with nothing to turn over.

// -----------
core.heading("REST Countries:  every country in the world, its flag, its capital, its money, its languages and its names")
////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// ## REST Countries:  every country in the world, its flag, its capital, its money, its languages and its names
////////////////////////////////////////////////////////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in RestCountries.spell.
// `rest countries` is what this wrote, from looking at the server:
//   spell place ingest https://cdn.jsdelivr.net/gh/mledoze/countries@5.1.0 --into RestCountries.api.spell
//     --name "rest countries" --no-ai --collections "countries=/countries.json"
// `spell place update RestCountries.api.spell` looks again, and changes only this file and RestCountries.api.json5.
// It's the data restcountries.com serves, from the repository that keeps it:  every country in one answer, with no paging.
// Its money, its languages and its names come keyed by a code, `"EUR": { ... }`, `"fra": "French"`:
// each is a list of things, each with its code, `the first translation in its translations where its code is "fra"`.

export class Country extends Thing {
  // - its "name" is a name
  static { this.declareProp("name", { type: "Name", declaredAt: { path: "/RestCountries.api.spell", start: 1102, end: 1122 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "tld" is a list of text
  static { this.declareProp("tld", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1124, end: 1151 } }) }
  get tld() { return this.getProp("tld") }
  set tld(value) { this.setProp("tld", value) }

  // - its "cca2" is text
  static { this.declareProp("cca2", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1153, end: 1171 } }) }
  get cca2() { return this.getProp("cca2") }
  set cca2(value) { this.setProp("cca2", value) }

  // - its "ccn3" is text
  static { this.declareProp("ccn3", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1173, end: 1191 } }) }
  get ccn3() { return this.getProp("ccn3") }
  set ccn3(value) { this.setProp("ccn3", value) }

  // - its "cca3" is text
  static { this.declareProp("cca3", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1193, end: 1211 } }) }
  get cca3() { return this.getProp("cca3") }
  set cca3(value) { this.setProp("cca3", value) }

  // - its "cioc" is text
  static { this.declareProp("cioc", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1213, end: 1231 } }) }
  get cioc() { return this.getProp("cioc") }
  set cioc(value) { this.setProp("cioc", value) }

  // - its "independent" is yes or no
  static { this.declareProp("independent", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1233, end: 1263 } }) }
  get independent() { return this.getProp("independent") }
  set independent(value) { this.setProp("independent", value) }

  // - its "status" is text
  static { this.declareProp("status", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1265, end: 1285 } }) }
  get status() { return this.getProp("status") }
  set status(value) { this.setProp("status", value) }

  // - its "un member" is yes or no
  static { this.declareProp("unMember", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1287, end: 1315 } }) }
  get unMember() { return this.getProp("unMember") }
  set unMember(value) { this.setProp("unMember", value) }

  // - its "un regional group" is text
  static { this.declareProp("unRegionalGroup", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1317, end: 1348 } }) }
  get unRegionalGroup() { return this.getProp("unRegionalGroup") }
  set unRegionalGroup(value) { this.setProp("unRegionalGroup", value) }

  // - its "currencies" is a list of currencies
  static { this.declareProp("currencies", { itemType: "Currency", init: () => new List({ instanceType: "Currency" }), declaredAt: { path: "/RestCountries.api.spell", start: 1350, end: 1390 } }) }
  get currencies() { return this.getProp("currencies") }
  set currencies(value) { this.setProp("currencies", value) }

  // - its "idd" is an idd
  static { this.declareProp("idd", { type: "Idd", declaredAt: { path: "/RestCountries.api.spell", start: 1392, end: 1411 } }) }
  get idd() { return this.getProp("idd") }
  set idd(value) { this.setProp("idd", value) }

  // - its "capital" is a list of text
  static { this.declareProp("capital", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1413, end: 1444 } }) }
  get capital() { return this.getProp("capital") }
  set capital(value) { this.setProp("capital", value) }

  // - its "alt spellings" is a list of text
  static { this.declareProp("altSpellings", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1446, end: 1483 } }) }
  get altSpellings() { return this.getProp("altSpellings") }
  set altSpellings(value) { this.setProp("altSpellings", value) }

  // - its "region" is text
  static { this.declareProp("region", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1485, end: 1505 } }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  // - its "subregion" is text
  static { this.declareProp("subregion", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1507, end: 1530 } }) }
  get subregion() { return this.getProp("subregion") }
  set subregion(value) { this.setProp("subregion", value) }

  // - its "languages" is a list of languages
  static { this.declareProp("languages", { itemType: "Language", init: () => new List({ instanceType: "Language" }), declaredAt: { path: "/RestCountries.api.spell", start: 1532, end: 1570 } }) }
  get languages() { return this.getProp("languages") }
  set languages(value) { this.setProp("languages", value) }

  // - its "translations" is a list of translations
  static { this.declareProp("translations", { itemType: "Translation", init: () => new List({ instanceType: "Translation" }), declaredAt: { path: "/RestCountries.api.spell", start: 1572, end: 1616 } }) }
  get translations() { return this.getProp("translations") }
  set translations(value) { this.setProp("translations", value) }

  // - its "latlng" is a list of numbers
  static { this.declareProp("latlng", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/RestCountries.api.spell", start: 1618, end: 1651 } }) }
  get latlng() { return this.getProp("latlng") }
  set latlng(value) { this.setProp("latlng", value) }

  // - its "landlocked" is yes or no
  static { this.declareProp("landlocked", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1653, end: 1682 } }) }
  get landlocked() { return this.getProp("landlocked") }
  set landlocked(value) { this.setProp("landlocked", value) }

  // - its "borders" is a list of text
  static { this.declareProp("borders", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1684, end: 1715 } }) }
  get borders() { return this.getProp("borders") }
  set borders(value) { this.setProp("borders", value) }

  // - its "area" is a number
  static { this.declareProp("area", { type: "number", declaredAt: { path: "/RestCountries.api.spell", start: 1717, end: 1739 } }) }
  get area() { return this.getProp("area") }
  set area(value) { this.setProp("area", value) }

  // - its "flag" is text
  static { this.declareProp("flag", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1741, end: 1759 } }) }
  get flag() { return this.getProp("flag") }
  set flag(value) { this.setProp("flag", value) }

  // - its "demonyms" is a demonym
  static { this.declareProp("demonyms", { type: "Demonym", declaredAt: { path: "/RestCountries.api.spell", start: 1761, end: 1788 } }) }
  get demonyms() { return this.getProp("demonyms") }
  set demonyms(value) { this.setProp("demonyms", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#rest_countries",
    collection: "countries",
    times: ["created", "modified"]
  }

  // - it is loaded from "/countries.json"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/RestCountries.api.spell", start: 1065, end: 1100 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "/countries.json"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/RestCountries.api.spell", start: 1065, end: 1100 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Name extends Thing {
  // - its "common" is text
  static { this.declareProp("common", { type: "text" }) }
  get common() { return this.getProp("common") }
  set common(value) { this.setProp("common", value) }

  // - its "official" is text
  static { this.declareProp("official", { type: "text" }) }
  get official() { return this.getProp("official") }
  set official(value) { this.setProp("official", value) }

  // - its "native" is a list of natives
  static { this.declareProp("native", { itemType: "Native", init: () => new List({ instanceType: "Native" }) }) }
  get native() { return this.getProp("native") }
  set native(value) { this.setProp("native", value) }
}

export class Native extends Thing {
  // - its "code" is text
  static { this.declareProp("code", { type: "text" }) }
  get code() { return this.getProp("code") }
  set code(value) { this.setProp("code", value) }

  // - its "official" is text
  static { this.declareProp("official", { type: "text" }) }
  get official() { return this.getProp("official") }
  set official(value) { this.setProp("official", value) }

  // - its "common" is text
  static { this.declareProp("common", { type: "text" }) }
  get common() { return this.getProp("common") }
  set common(value) { this.setProp("common", value) }
}

export class Currency extends Thing {
  // - its "code" is text
  static { this.declareProp("code", { type: "text" }) }
  get code() { return this.getProp("code") }
  set code(value) { this.setProp("code", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "symbol" is text
  static { this.declareProp("symbol", { type: "text" }) }
  get symbol() { return this.getProp("symbol") }
  set symbol(value) { this.setProp("symbol", value) }

  draw() {
    return h("ui-text",
      () => this.name,
      " (",
      () => this.symbol,
      ") ",
      h("ui-text", { color: "grey" }, () => this.code)
    )
  }
}

export class Idd extends Thing {
  // - its "root" is text
  static { this.declareProp("root", { type: "text" }) }
  get root() { return this.getProp("root") }
  set root(value) { this.setProp("root", value) }

  // - its "suffixes" is a list of text
  static { this.declareProp("suffixes", { itemType: "text", init: () => new List({ instanceType: "text" }) }) }
  get suffixes() { return this.getProp("suffixes") }
  set suffixes(value) { this.setProp("suffixes", value) }
}

export class Language extends Thing {
  // - its "code" is text
  static { this.declareProp("code", { type: "text" }) }
  get code() { return this.getProp("code") }
  set code(value) { this.setProp("code", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text" }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  draw() {
    return h("ui-text", () => this.name)
  }
}

export class Translation extends Thing {
  // - its "code" is text
  static { this.declareProp("code", { type: "text" }) }
  get code() { return this.getProp("code") }
  set code(value) { this.setProp("code", value) }

  // - its "official" is text
  static { this.declareProp("official", { type: "text" }) }
  get official() { return this.getProp("official") }
  set official(value) { this.setProp("official", value) }

  // - its "common" is text
  static { this.declareProp("common", { type: "text" }) }
  get common() { return this.getProp("common") }
  set common(value) { this.setProp("common", value) }
}

export class Demonym extends Thing {
  // - its "eng" is an eng
  static { this.declareProp("eng", { type: "Eng" }) }
  get eng() { return this.getProp("eng") }
  set eng(value) { this.setProp("eng", value) }

  // - its "fra" is a fra
  static { this.declareProp("fra", { type: "Fra" }) }
  get fra() { return this.getProp("fra") }
  set fra(value) { this.setProp("fra", value) }
}

export class Eng extends Thing {
  // - its "f" is text
  static { this.declareProp("f", { type: "text" }) }
  get f() { return this.getProp("f") }
  set f(value) { this.setProp("f", value) }

  // - its "m" is text
  static { this.declareProp("m", { type: "text" }) }
  get m() { return this.getProp("m") }
  set m(value) { this.setProp("m", value) }
}

export class Fra extends Thing {
  // - its "f" is text
  static { this.declareProp("f", { type: "text" }) }
  get f() { return this.getProp("f") }
  set f(value) { this.setProp("f", value) }

  // - its "m" is text
  static { this.declareProp("m", { type: "text" }) }
  get m() { return this.getProp("m") }
  set m(value) { this.setProp("m", value) }
}

export class RestCountry extends Place {}
export const restCountries = core.place(new RestCountry(), {
  name: "@spell/examples/PublicServers#rest_countries",
  kind: "web server",
  at: "https://cdn.jsdelivr.net/gh/mledoze/countries@5.1.0",
  checkedEvery: 30,
  collections: { countries: { at: "/countries.json" } }
})

// -----------
core.heading("REST Countries")
////////////////////
// ## REST Countries
////////////////////
// Every country in the world, by region:  its flag, its capital, its money and its languages, and its name in another language.
// Every thing it shows is in RestCountries.api.spell, as `spell place ingest` wrote it;  each type below adds to its type there,
// with `<extend>`, so looking again at the server never touches a line of this.
// All 250 come in one request, with no paging:  picking a region only looks through them again.

export class RestCountriesPage extends Thing {
  // - its "region" is text
  static { this.declareProp("region", { type: "text" }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  /** its language's code, as REST Countries keys its names:  `fra`, `spa`, `deu`, `jpn` */
  // - its "language" is text
  //   -- its language's code, as REST Countries keys its names: `fra`, `spa`, `deu`, `jpn`
  static { this.declareProp("language", { type: "text" }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  create() {
    this.region = "Europe"
    this.language = "fra"
  }

  /** The region's, looked through here:  REST Countries sends every one at once */
  static { this.declareProp("countries", { declaredAt: { path: "/RestCountries.spell", start: 719, end: 826 }, readsFrom: ["@spell/examples/PublicServers#rest_countries"] }) }
  get countries() { return core.waitedValue(this, "countries", () => core.waitedSteps(this, function* () {
    return core.sortedBy(core.filter(yield core.savedThings(Country, {}, "looks through"), (country) => country.region === this.region), (item) => item.name?.common)
  }), () => [this.region]) }

  pickRegionRegion(region) {
    this.region = region
  }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-stack", { spacing: "sm" },
        h("ui-form", { "prop:value": this },
          h("ui-stack", { direction: "horizontal", wrap: true, align: "center", justify: "between", spacing: "sm" },
            h("ui-header", { size: "large" }, "The world's countries, from REST Countries"),
            h("ui-select", { name: "language", "aria-label": "Names in" },
              h("ui-item", { value: "fra" }, "Français"),
              h("ui-item", { value: "spa" }, "Español"),
              h("ui-item", { value: "deu" }, "Deutsch"),
              h("ui-item", { value: "jpn" }, "日本語")
            )
          )
        ),
        h("ui-toolbar", { appearance: "secondary", "aria-label": "Regions" },
          h("ui-item", {
            active: () => this.region === "Africa",
            onClick: core.pressed(this, () => this.pickRegionRegion("Africa")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Africa"),
          h("ui-item", {
            active: () => this.region === "Americas",
            onClick: core.pressed(this, () => this.pickRegionRegion("Americas")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "The Americas"),
          h("ui-item", {
            active: () => this.region === "Asia",
            onClick: core.pressed(this, () => this.pickRegionRegion("Asia")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Asia"),
          h("ui-item", {
            active: () => this.region === "Europe",
            onClick: core.pressed(this, () => this.pickRegionRegion("Europe")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Europe"),
          h("ui-item", {
            active: () => this.region === "Oceania",
            onClick: core.pressed(this, () => this.pickRegionRegion("Oceania")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "Oceania"),
          h("ui-item", {
            active: () => this.region === "Antarctic",
            onClick: core.pressed(this, () => this.pickRegionRegion("Antarctic")),
            style: "cursor:var(--ui-control-cursor,pointer);user-select:none"
          }, "The Antarctic")
        )
      ),
      () => this.drawCountriesTable(),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://github.com/mledoze/countries" }, "the data REST Countries serves"),
        ", every country in one request."
      )
    )
  }

  drawCountriesTable() {
    // A row a country:  its flag and name, its name in the language picked, its capital, its money and its languages;  each of those keyed by a code, `EUR`, `fra`, a list of things with that code
    return core.drawRead(() => this.countries, (country) => [
      h("ui-cell", { "data-column": "Flag", align: "center" },
        h("ui-text", { size: "big" }, () => country.flag)
      ),
      h("ui-cell", { "data-column": "Country", header: true }, () => country.name?.common),
      h("ui-cell", { "data-column": "Its name there" },
        () => core.getItemAt(core.filter(country.translations, (translation) => translation.code === publicServers.atlas.language), 0)?.common
      ),
      h("ui-cell", { "data-column": "Capital" }, () => core.getItemAt(country.capital, 0)),
      h("ui-cell", { "data-column": "Money" },
        h("ui-stack", { spacing: "none" }, () => core.drawItems(country.currencies))
      ),
      h("ui-cell", { "data-column": "Languages" },
        h("ui-stack", { direction: "horizontal", wrap: true, spacing: "xs" },
          () => core.drawItems(country.languages)
        )
      )
    ], {
      waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "countries_table" },
        "Asking REST Countries"
      ),
      failedSay: () => "REST Countries can't be reached just now.",
      items: () => h("ui-table", { appearance: "very-basic", padding: "compact", "vertical-align": "top", part: "countries_table" },
        h("ui-row")
      )
    })
  }
}
core.describeAction(RestCountriesPage, "pickRegionRegion", { title: "Pick Region Region", undoneAs: "Pick Region Region" })

core.heading("Its money")
///////////////
// ## Its money
///////////////
// Its name, its symbol and its code:  `Euro`, `€`, `EUR`.

core.heading("A language")
////////////////
// ## A language
////////////////
// Its name in English, keyed by its code:  `French`, `fra`.

// -----------
core.heading("Wikipedia:  the edits people make to it, as they happen")
/////////////////////////////////////////////////////////////
// ## Wikipedia:  the edits people make to it, as they happen
/////////////////////////////////////////////////////////////
// A server other people run, and what it holds.  What's drawn from it is in Wikipedia.spell.
// Written by hand, not by `spell place ingest`:  its list of recent changes is read once, then Wikimedia's stream
// tells of each new one as it's made, one message an edit, from every Wikimedia wiki at once.
// It takes no key, and no writes.

export class RecentChange extends Thing {
  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 790, end: 809 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "user" is text
  static { this.declareProp("user", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 811, end: 829 } }) }
  get user() { return this.getProp("user") }
  set user(value) { this.setProp("user", value) }

  // - its "comment" is text
  static { this.declareProp("comment", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 831, end: 852 } }) }
  get comment() { return this.getProp("comment") }
  set comment(value) { this.setProp("comment", value) }

  /** which wiki it was made on:  `enwiki` is English Wikipedia */
  // - its "wiki" is text
  //   -- which wiki it was made on: `enwiki` is English Wikipedia
  static { this.declareProp("wiki", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 854, end: 935 } }) }
  get wiki() { return this.getProp("wiki") }
  set wiki(value) { this.setProp("wiki", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#wikipedia",
    collection: "recent_changes",
    times: ["created", "modified"]
  }

  // - it is loaded from "?action=query&list=recentchanges&rcprop=ids|title|user|timestamp|comment&format=json&formatversion=2&origin=*"
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/Wikipedia.api.spell", start: 580, end: 709 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it is loaded from "?action=query&list=recentchanges&rcprop=ids|title|user|timestamp|comment&format=json&formatversion=2&origin=*"
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/Wikipedia.api.spell", start: 580, end: 709 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Wikipedia extends Place {}
export const wikipedia = core.place(new Wikipedia(), {
  name: "@spell/examples/PublicServers#wikipedia",
  kind: "web server",
  at: "https://en.wikipedia.org/w/api.php",
  readOnly: true,
  idColumn: "rcid",
  rowsIn: "query.recentchanges",
  collections: { recentChanges: { at: "?action=query&list=recentchanges&rcprop=ids|title|user|timestamp|comment&format=json&formatversion=2&origin=*", announces: "https://stream.wikimedia.org/v2/stream/recentchange" } }
})

// -----------
core.heading("Wikipedia")
///////////////
// ## Wikipedia
///////////////
// English Wikipedia as it's edited:  each edit shows the moment someone makes it, newest first.
// Every thing it shows is in Wikipedia.api.spell.  Nothing here asks again:  Wikimedia's stream tells of each edit,
// and carries on where it left off after the wifi drops.

export class WikipediaPage extends Thing {
  /** English Wikipedia's own:  the stream tells of every wiki's */
  static { this.declareProp("edits", { declaredAt: { path: "/Wikipedia.spell", start: 316, end: 424 }, readsFrom: ["@spell/examples/PublicServers#wikipedia"] }) }
  get edits() { return core.waitedValue(this, "edits", () => core.waitedSteps(this, function* () {
    return core.sortedBy(core.filter(yield core.savedThings(RecentChange, {}, "looks through"), (recentchange) => recentchange.wiki === "enwiki"), (item) => core.descending(item.id))
  })) }

  draw() {
    return h("ui-stack", { spacing: "xl" },
      h("ui-stack", { spacing: "sm" },
        h("ui-header", { size: "large" }, "Wikipedia, as it's edited"),
        h("ui-text", { color: "grey" }, "Each edit shows here the moment someone makes it.")
      ),
      () => this.drawEditsTable(),
      h("ui-text", { size: "small", paragraph: true },
        "From ",
        h("ui-link", { link: "https://wikitech.wikimedia.org/wiki/Event_Platform/EventStreams_HTTP_Service" },
          "Wikimedia's stream of recent changes"
        ),
        ", heard live."
      )
    )
  }

  drawEditsTable() {
    return core.drawRead(() => this.edits, (edit) => [
      h("ui-cell", { "data-column": "Page", header: true }, () => edit.title),
      h("ui-cell", { "data-column": "By" }, () => edit.user),
      h("ui-cell", { "data-column": "What they said" }, () => edit.comment)
    ], {
      waiting: () => h("ui-loader", { visible: true, inline: true, text: true, part: "edits_table" },
        "Listening to Wikipedia"
      ),
      failedSay: () => "Wikipedia can't be reached just now.",
      items: () => h("ui-table", { appearance: "very-basic", padding: "compact", "vertical-align": "top", part: "edits_table" },
        h("ui-row")
      )
    })
  }
}
// -----------
core.heading("Data Explorer")
///////////////////
// ## Data Explorer
///////////////////
// Every collection here that's read with no search and no key, in the data explorer library's tables:  JSONPlaceholder's
// posts, comments, users and todos, and REST Countries' countries, a tab each.
// Nobody lists their columns:  each tab, each column and each link comes from the API files, as `spell place ingest`
// wrote them.  A row opens its record in the site's side bar (PublicServers.spell:  `it has a record sidebar`).
// - Drawn inside the Public Servers page, its open collection, sort and searches are kept while it's open, not in the
//   address:  the address holds the page's tab (`?server=explorer`), and the record open (`#record/post/2`).
// The servers that need a search (Open Library, the Met) or a key (GitHub), or answer a forecast or a stream
// (Open-Meteo, Wikipedia), keep their own tabs.

export class PublicDataPage extends DataExplorerPage {
  static elementTag = core.defineElement(this, "test-project")

  /** JSONPlaceholder's first, then REST Countries' */
  get collections() { return core.waitedValue(this, "collections", () => core.waitedSteps(this, function* () {
    const found = new List({ instanceType: "collection" })
    core.map((yield core.collectionsIn("@spell/examples/PublicServers#jsonplaceholder")), (listed) => found.append(listed))
    core.map((yield core.collectionsIn("@spell/examples/PublicServers#rest_countries")), (listed) => found.append(listed))
    return found
  })) }

  static drawsWaiting = true
  draw() {
    return h("data-explorer-data-explorer", { "prop:collections": () => this.collections, "prop:page": this })
  }
}
// -----------
core.heading("Public Servers")
////////////////////
// ## Public Servers
////////////////////
// Servers other people run, each read through the Spell `spell place ingest` wrote for it, untouched:  each a page of its own, on a tab, in one centred column.
// The tab chosen, and each page's search, are kept in the page's address (`?server=met&art=van+gogh`), so Back steps through them.
// GitHub's is first, then Open Library's, then JSONPlaceholder's, which takes writes, then Open-Meteo's, the weather, then the Met Museum's artworks, then REST Countries', every country, then Wikipedia's edits, live.
// Last, the Data Explorer (DataExplorer.spell):  JSONPlaceholder's and REST Countries' collections as tables, from the data explorer library.
// It's a page of a site, not an app, so a table's row can open its record in the site's side bar.

export class PublicServer extends Page {
  static elementTag = core.defineElement(this, "test-project")
  static layout = false

  // - its "tab" is text
  static { this.declareProp("tab", { type: "text" }) }
  get tab() { return this.getProp("tab") }
  set tab(value) { this.setProp("tab", value) }

  // "github" is a new github page
  static { this.declareProp("github", { init: () => new GithubPage({ id: "github" }), early: true }) }
  get github() { return this.getProp("github") }
  set github(value) { this.setProp("github", value) }

  // "library" is a new open library page
  static { this.declareProp("library", { init: () => new OpenLibraryPage({ id: "library" }), early: true }) }
  get library() { return this.getProp("library") }
  set library(value) { this.setProp("library", value) }

  // "weather" is a new open meteo page
  static { this.declareProp("weather", { init: () => new OpenMeteoPage({ id: "weather" }), early: true }) }
  get weather() { return this.getProp("weather") }
  set weather(value) { this.setProp("weather", value) }

  // "museum" is a new met museum page
  static { this.declareProp("museum", { init: () => new MetMuseumPage({ id: "museum" }), early: true }) }
  get museum() { return this.getProp("museum") }
  set museum(value) { this.setProp("museum", value) }

  // "atlas" is a new rest countries page
  static { this.declareProp("atlas", { init: () => new RestCountriesPage({ id: "atlas" }), early: true }) }
  get atlas() { return this.getProp("atlas") }
  set atlas(value) { this.setProp("atlas", value) }

  // "wiki" is a new wikipedia page
  static { this.declareProp("wiki", { init: () => new WikipediaPage({ id: "wiki" }), early: true }) }
  get wiki() { return this.getProp("wiki") }
  set wiki(value) { this.setProp("wiki", value) }

  // "explorer" is a new public data page
  static { this.declareProp("explorer", { init: () => new PublicDataPage({ id: "explorer" }), early: true }) }
  get explorer() { return this.getProp("explorer") }
  set explorer(value) { this.setProp("explorer", value) }

  create() {
    this.tab = "github"
  }

  draw() {
    return h("ui-container",
      h("ui-stack", { spacing: "lg" },
        h("ui-form", { "prop:value": this },
          h("ui-tabs", { name: "tab", parameter: "server", appearance: "secondary pointing basic", "aria-label": "Servers" },
            h("ui-tab", { label: "GitHub", value: "github" }),
            h("ui-tab", { label: "Open Library", value: "library" }),
            h("ui-tab", { label: "JSONPlaceholder", value: "jsonplaceholder" }),
            h("ui-tab", { label: "Open-Meteo", value: "weather" }),
            h("ui-tab", { label: "The Met", value: "met" }),
            h("ui-tab", { label: "REST Countries", value: "countries" }),
            h("ui-tab", { label: "Wikipedia", value: "wikipedia" }),
            h("ui-tab", { label: "Data Explorer", value: "explorer" })
          )
        ),
        () => this.drawServer()
      )
    )
  }

  drawServer() {
    // The tab's page:  its own drawing, so its `if` picks just one, and only that one asks its server
    if (this.tab === "github") return core.drawThing(this.github)
    else if (this.tab === "library") return core.drawThing(this.library)
    else if (this.tab === "jsonplaceholder") return core.drawThing(new JsonplaceholderPage())
    else if (this.tab === "weather") return core.drawThing(this.weather)
    else if (this.tab === "met") return core.drawThing(this.museum)
    else if (this.tab === "countries") return core.drawThing(this.atlas)
    else if (this.tab === "wikipedia") return core.drawThing(this.wiki)
    else if (this.tab === "explorer") return core.drawThing(this.explorer)
  }
}
export const publicServers = new PublicServer()

/** The site around the page:  its one page, and the side bar a data explorer row opens (DataExplorer.spell) */
export class PublicServersSite extends Site {
  static elementTag = core.defineElement(this, "test-project")
  get loading() {
    return "skeleton"
  }
  static pages = [{
    name: "public servers",
    page: "PublicServer",
    address: "/"
  }]
  static sidebars = [{ name: "record sidebar", view: "RecordSidebar" }]
}
export const publicServersSite = new PublicServersSite()
// -----------
if (!core.isCarryingOver) publicServersSite.start()
