import { core, Thing, List, App, Page, Place, h } from "@spell/core"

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
  static { this.declareProp("url", { type: "Issue", link: true, declaredAt: { path: "/GitHub.api.spell", start: 1737, end: 1758 } }) }
  get url() { return core.linked(this, "url", Issue) }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "repository url" is text
  //   -- an address
  static { this.declareProp("repositoryUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1760, end: 1804 } }) }
  get repositoryUrl() { return this.getProp("repositoryUrl") }
  set repositoryUrl(value) { this.setProp("repositoryUrl", value) }

  /** an address */
  // - its "labels url" is text
  //   -- an address
  static { this.declareProp("labelsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1806, end: 1846 } }) }
  get labelsUrl() { return this.getProp("labelsUrl") }
  set labelsUrl(value) { this.setProp("labelsUrl", value) }

  /** an address */
  // - its "comments url" is text
  //   -- an address
  static { this.declareProp("commentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1848, end: 1890 } }) }
  get commentsUrl() { return this.getProp("commentsUrl") }
  set commentsUrl(value) { this.setProp("commentsUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1892, end: 1932 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1934, end: 1972 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 1974, end: 1995 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  // - its "number" is a number
  static { this.declareProp("number", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 1997, end: 2021 } }) }
  get number() { return this.getProp("number") }
  set number(value) { this.setProp("number", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2023, end: 2042 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "user" is an issue user
  static { this.declareProp("user", { type: "IssueUser", declaredAt: { path: "/GitHub.api.spell", start: 2044, end: 2071 } }) }
  get user() { return this.getProp("user") }
  set user(value) { this.setProp("user", value) }

  // - its "labels" is a list of labels
  static { this.declareProp("labels", { itemType: "Label", init: () => new List({ instanceType: "Label" }), declaredAt: { path: "/GitHub.api.spell", start: 2073, end: 2105 } }) }
  get labels() { return this.getProp("labels") }
  set labels(value) { this.setProp("labels", value) }

  // - its "state" is text
  static { this.declareProp("state", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2107, end: 2126 } }) }
  get state() { return this.getProp("state") }
  set state(value) { this.setProp("state", value) }

  // - its "locked" is yes or no
  static { this.declareProp("locked", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 2128, end: 2153 } }) }
  get locked() { return this.getProp("locked") }
  set locked(value) { this.setProp("locked", value) }

  // - its "assignees" is a list of assignees
  static { this.declareProp("assignees", { itemType: "Assignee", init: () => new List({ instanceType: "Assignee" }), declaredAt: { path: "/GitHub.api.spell", start: 2155, end: 2193 } }) }
  get assignees() { return this.getProp("assignees") }
  set assignees(value) { this.setProp("assignees", value) }

  // - its "comments" is a number
  static { this.declareProp("comments", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 2195, end: 2221 } }) }
  get comments() { return this.getProp("comments") }
  set comments(value) { this.setProp("comments", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2223, end: 2249 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2251, end: 2277 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "author association" is text
  static { this.declareProp("authorAssociation", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2279, end: 2311 } }) }
  get authorAssociation() { return this.getProp("authorAssociation") }
  set authorAssociation(value) { this.setProp("authorAssociation", value) }

  // - its "issue field values" is a list of text
  static { this.declareProp("issueFieldValues", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/GitHub.api.spell", start: 2313, end: 2355 } }) }
  get issueFieldValues() { return this.getProp("issueFieldValues") }
  set issueFieldValues(value) { this.setProp("issueFieldValues", value) }

  // - its "sub issues summary" is a sub issues summary
  static { this.declareProp("subIssuesSummary", { type: "SubIssuesSummary", declaredAt: { path: "/GitHub.api.spell", start: 2357, end: 2405 } }) }
  get subIssuesSummary() { return this.getProp("subIssuesSummary") }
  set subIssuesSummary(value) { this.setProp("subIssuesSummary", value) }

  // - its "issue dependencies summary" is an issue dependencies summary
  static { this.declareProp("issueDependenciesSummary", { type: "IssueDependenciesSummary", declaredAt: { path: "/GitHub.api.spell", start: 2407, end: 2472 } }) }
  get issueDependenciesSummary() { return this.getProp("issueDependenciesSummary") }
  set issueDependenciesSummary(value) { this.setProp("issueDependenciesSummary", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2474, end: 2492 } }) }
  get body() { return this.getProp("body") }
  set body(value) { this.setProp("body", value) }

  // - its "reactions" is a reaction
  static { this.declareProp("reactions", { type: "Reaction", declaredAt: { path: "/GitHub.api.spell", start: 2494, end: 2523 } }) }
  get reactions() { return this.getProp("reactions") }
  set reactions(value) { this.setProp("reactions", value) }

  /** an address */
  // - its "timeline url" is text
  //   -- an address
  static { this.declareProp("timelineUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2525, end: 2567 } }) }
  get timelineUrl() { return this.getProp("timelineUrl") }
  set timelineUrl(value) { this.setProp("timelineUrl", value) }

  // - its "performed via github app" is a performed via github app
  static { this.declareProp("performedViaGithubApp", { type: "PerformedViaGithubApp", declaredAt: { path: "/GitHub.api.spell", start: 2569, end: 2629 } }) }
  get performedViaGithubApp() { return this.getProp("performedViaGithubApp") }
  set performedViaGithubApp(value) { this.setProp("performedViaGithubApp", value) }

  // - its "state reason" is text
  static { this.declareProp("stateReason", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2631, end: 2657 } }) }
  get stateReason() { return this.getProp("stateReason") }
  set stateReason(value) { this.setProp("stateReason", value) }

  // - its "draft" is yes or no
  static { this.declareProp("draft", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 2659, end: 2683 } }) }
  get draft() { return this.getProp("draft") }
  set draft(value) { this.setProp("draft", value) }

  // - its "pull request" is a pull request
  static { this.declareProp("pullRequest", { type: "PullRequest", declaredAt: { path: "/GitHub.api.spell", start: 2685, end: 2721 } }) }
  get pullRequest() { return this.getProp("pullRequest") }
  set pullRequest(value) { this.setProp("pullRequest", value) }

  // - its "assignee" is an assignee
  static { this.declareProp("assignee", { type: "Assignee", declaredAt: { path: "/GitHub.api.spell", start: 2723, end: 2752 } }) }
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
    times: ["created", "modified"], select: ["htmlUrl", "number", "title", "user", "state", "comments", "createdAt", "body", "pullRequest"] }

  // - it lives in github
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 1717, end: 1735 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in github
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 1717, end: 1735 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Contributor extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2802, end: 2821 } }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2823, end: 2844 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2846, end: 2886 } }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2888, end: 2913 } }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2915, end: 2948 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2950, end: 2988 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 2990, end: 3033 } }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3035, end: 3078 } }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3080, end: 3119 } }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3121, end: 3162 } }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3164, end: 3211 } }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3213, end: 3260 } }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3262, end: 3301 } }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3303, end: 3343 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3345, end: 3394 } }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3396, end: 3414 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3416, end: 3444 } }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 3446, end: 3475 } }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }

  // - its "contributions" is a number
  static { this.declareProp("contributions", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 3477, end: 3508 } }) }
  get contributions() { return this.getProp("contributions") }
  set contributions(value) { this.setProp("contributions", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#github",
    collection: "contributors",
    times: ["created", "modified"], select: ["login", "avatarUrl", "htmlUrl", "type"] }

  // - it lives in github
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2782, end: 2800 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in github
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 2782, end: 2800 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class User extends Thing {
  // - its "login" is text
  static { this.declareProp("login", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3551, end: 3570 } }) }
  get login() { return this.getProp("login") }
  set login(value) { this.setProp("login", value) }

  // - its "id" is a number
  static { this.declareProp("idField", { type: "number", storedAs: "id", declaredAt: { path: "/GitHub.api.spell", start: 3572, end: 3592 } }) }
  get idField() { return this.getProp("idField") }
  set idField(value) { this.setProp("idField", value) }

  // - its "node id" is text
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3594, end: 3615 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  /** an address */
  // - its "avatar url" is text
  //   -- an address
  static { this.declareProp("avatarUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3617, end: 3657 } }) }
  get avatarUrl() { return this.getProp("avatarUrl") }
  set avatarUrl(value) { this.setProp("avatarUrl", value) }

  // - its "gravatar id" is text
  static { this.declareProp("gravatarId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3659, end: 3684 } }) }
  get gravatarId() { return this.getProp("gravatarId") }
  set gravatarId(value) { this.setProp("gravatarId", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3686, end: 3719 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3721, end: 3759 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  /** an address */
  // - its "followers url" is text
  //   -- an address
  static { this.declareProp("followersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3761, end: 3804 } }) }
  get followersUrl() { return this.getProp("followersUrl") }
  set followersUrl(value) { this.setProp("followersUrl", value) }

  /** an address */
  // - its "following url" is text
  //   -- an address
  static { this.declareProp("followingUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3806, end: 3849 } }) }
  get followingUrl() { return this.getProp("followingUrl") }
  set followingUrl(value) { this.setProp("followingUrl", value) }

  /** an address */
  // - its "gists url" is text
  //   -- an address
  static { this.declareProp("gistsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3851, end: 3890 } }) }
  get gistsUrl() { return this.getProp("gistsUrl") }
  set gistsUrl(value) { this.setProp("gistsUrl", value) }

  /** an address */
  // - its "starred url" is text
  //   -- an address
  static { this.declareProp("starredUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3892, end: 3933 } }) }
  get starredUrl() { return this.getProp("starredUrl") }
  set starredUrl(value) { this.setProp("starredUrl", value) }

  /** an address */
  // - its "subscriptions url" is text
  //   -- an address
  static { this.declareProp("subscriptionsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3935, end: 3982 } }) }
  get subscriptionsUrl() { return this.getProp("subscriptionsUrl") }
  set subscriptionsUrl(value) { this.setProp("subscriptionsUrl", value) }

  /** an address */
  // - its "organizations url" is text
  //   -- an address
  static { this.declareProp("organizationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 3984, end: 4031 } }) }
  get organizationsUrl() { return this.getProp("organizationsUrl") }
  set organizationsUrl(value) { this.setProp("organizationsUrl", value) }

  /** an address */
  // - its "repos url" is text
  //   -- an address
  static { this.declareProp("reposUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4033, end: 4072 } }) }
  get reposUrl() { return this.getProp("reposUrl") }
  set reposUrl(value) { this.setProp("reposUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4074, end: 4114 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "received events url" is text
  //   -- an address
  static { this.declareProp("receivedEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4116, end: 4165 } }) }
  get receivedEventsUrl() { return this.getProp("receivedEventsUrl") }
  set receivedEventsUrl(value) { this.setProp("receivedEventsUrl", value) }

  // - its "type" is text
  static { this.declareProp("type", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4167, end: 4185 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "user view type" is text
  static { this.declareProp("userViewType", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4187, end: 4215 } }) }
  get userViewType() { return this.getProp("userViewType") }
  set userViewType(value) { this.setProp("userViewType", value) }

  // - its "site admin" is yes or no
  static { this.declareProp("siteAdmin", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 4217, end: 4246 } }) }
  get siteAdmin() { return this.getProp("siteAdmin") }
  set siteAdmin(value) { this.setProp("siteAdmin", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4248, end: 4266 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "company" is text
  static { this.declareProp("company", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4268, end: 4289 } }) }
  get company() { return this.getProp("company") }
  set company(value) { this.setProp("company", value) }

  /** an address */
  // - its "blog" is text
  //   -- an address
  static { this.declareProp("blog", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4291, end: 4325 } }) }
  get blog() { return this.getProp("blog") }
  set blog(value) { this.setProp("blog", value) }

  // - its "location" is text
  static { this.declareProp("location", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4327, end: 4349 } }) }
  get location() { return this.getProp("location") }
  set location(value) { this.setProp("location", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4351, end: 4370 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "twitter username" is text
  static { this.declareProp("twitterUsername", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4372, end: 4402 } }) }
  get twitterUsername() { return this.getProp("twitterUsername") }
  set twitterUsername(value) { this.setProp("twitterUsername", value) }

  // - its "public repos" is a number
  static { this.declareProp("publicRepos", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4404, end: 4434 } }) }
  get publicRepos() { return this.getProp("publicRepos") }
  set publicRepos(value) { this.setProp("publicRepos", value) }

  // - its "public gists" is a number
  static { this.declareProp("publicGists", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4436, end: 4466 } }) }
  get publicGists() { return this.getProp("publicGists") }
  set publicGists(value) { this.setProp("publicGists", value) }

  // - its "followers" is a number
  static { this.declareProp("followers", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4468, end: 4495 } }) }
  get followers() { return this.getProp("followers") }
  set followers(value) { this.setProp("followers", value) }

  // - its "following" is a number
  static { this.declareProp("following", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 4497, end: 4524 } }) }
  get following() { return this.getProp("following") }
  set following(value) { this.setProp("following", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 4526, end: 4552 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 4554, end: 4580 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "bio" is text
  static { this.declareProp("bio", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 4582, end: 4599 } }) }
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
    times: ["created", "modified"], select: ["login", "avatarUrl", "htmlUrl", "type", "name", "email", "publicRepos", "followers", "createdAt", "bio"] }

  // - it lives in github
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 3531, end: 3549 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in github
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 3531, end: 3549 } }) }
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
  static { this.declareProp("nodeId", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7824, end: 7845 } }) }
  get nodeId() { return this.getProp("nodeId") }
  set nodeId(value) { this.setProp("nodeId", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7847, end: 7865 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "full name" is text
  static { this.declareProp("fullName", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7867, end: 7890 } }) }
  get fullName() { return this.getProp("fullName") }
  set fullName(value) { this.setProp("fullName", value) }

  // - its "private" is yes or no
  static { this.declareProp("private", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 7892, end: 7918 } }) }
  get private() { return this.getProp("private") }
  set private(value) { this.setProp("private", value) }

  // - its "owner" is an owner
  static { this.declareProp("owner", { type: "Owner", declaredAt: { path: "/GitHub.api.spell", start: 7920, end: 7943 } }) }
  get owner() { return this.getProp("owner") }
  set owner(value) { this.setProp("owner", value) }

  /** an address */
  // - its "html url" is text
  //   -- an address
  static { this.declareProp("htmlUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7945, end: 7983 } }) }
  get htmlUrl() { return this.getProp("htmlUrl") }
  set htmlUrl(value) { this.setProp("htmlUrl", value) }

  // - its "description" is text
  static { this.declareProp("description", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 7985, end: 8010 } }) }
  get description() { return this.getProp("description") }
  set description(value) { this.setProp("description", value) }

  // - its "fork" is yes or no
  static { this.declareProp("fork", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 8012, end: 8035 } }) }
  get fork() { return this.getProp("fork") }
  set fork(value) { this.setProp("fork", value) }

  /** an address */
  // - its "url" is text
  //   -- an address
  static { this.declareProp("url", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8037, end: 8070 } }) }
  get url() { return this.getProp("url") }
  set url(value) { this.setProp("url", value) }

  /** an address */
  // - its "forks url" is text
  //   -- an address
  static { this.declareProp("forksUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8072, end: 8111 } }) }
  get forksUrl() { return this.getProp("forksUrl") }
  set forksUrl(value) { this.setProp("forksUrl", value) }

  /** an address */
  // - its "keys url" is text
  //   -- an address
  static { this.declareProp("keysUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8113, end: 8151 } }) }
  get keysUrl() { return this.getProp("keysUrl") }
  set keysUrl(value) { this.setProp("keysUrl", value) }

  /** an address */
  // - its "collaborators url" is text
  //   -- an address
  static { this.declareProp("collaboratorsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8153, end: 8200 } }) }
  get collaboratorsUrl() { return this.getProp("collaboratorsUrl") }
  set collaboratorsUrl(value) { this.setProp("collaboratorsUrl", value) }

  /** an address */
  // - its "teams url" is text
  //   -- an address
  static { this.declareProp("teamsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8202, end: 8241 } }) }
  get teamsUrl() { return this.getProp("teamsUrl") }
  set teamsUrl(value) { this.setProp("teamsUrl", value) }

  /** an address */
  // - its "hooks url" is text
  //   -- an address
  static { this.declareProp("hooksUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8243, end: 8282 } }) }
  get hooksUrl() { return this.getProp("hooksUrl") }
  set hooksUrl(value) { this.setProp("hooksUrl", value) }

  /** an address */
  // - its "issue events url" is text
  //   -- an address
  static { this.declareProp("issueEventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8284, end: 8330 } }) }
  get issueEventsUrl() { return this.getProp("issueEventsUrl") }
  set issueEventsUrl(value) { this.setProp("issueEventsUrl", value) }

  /** an address */
  // - its "events url" is text
  //   -- an address
  static { this.declareProp("eventsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8332, end: 8372 } }) }
  get eventsUrl() { return this.getProp("eventsUrl") }
  set eventsUrl(value) { this.setProp("eventsUrl", value) }

  /** an address */
  // - its "assignees url" is text
  //   -- an address
  static { this.declareProp("assigneesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8374, end: 8417 } }) }
  get assigneesUrl() { return this.getProp("assigneesUrl") }
  set assigneesUrl(value) { this.setProp("assigneesUrl", value) }

  /** an address */
  // - its "branches url" is text
  //   -- an address
  static { this.declareProp("branchesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8419, end: 8461 } }) }
  get branchesUrl() { return this.getProp("branchesUrl") }
  set branchesUrl(value) { this.setProp("branchesUrl", value) }

  /** an address */
  // - its "tags url" is text
  //   -- an address
  static { this.declareProp("tagsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8463, end: 8501 } }) }
  get tagsUrl() { return this.getProp("tagsUrl") }
  set tagsUrl(value) { this.setProp("tagsUrl", value) }

  /** an address */
  // - its "blobs url" is text
  //   -- an address
  static { this.declareProp("blobsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8503, end: 8542 } }) }
  get blobsUrl() { return this.getProp("blobsUrl") }
  set blobsUrl(value) { this.setProp("blobsUrl", value) }

  /** an address */
  // - its "git tags url" is text
  //   -- an address
  static { this.declareProp("gitTagsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8544, end: 8586 } }) }
  get gitTagsUrl() { return this.getProp("gitTagsUrl") }
  set gitTagsUrl(value) { this.setProp("gitTagsUrl", value) }

  /** an address */
  // - its "git refs url" is text
  //   -- an address
  static { this.declareProp("gitRefsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8588, end: 8630 } }) }
  get gitRefsUrl() { return this.getProp("gitRefsUrl") }
  set gitRefsUrl(value) { this.setProp("gitRefsUrl", value) }

  /** an address */
  // - its "trees url" is text
  //   -- an address
  static { this.declareProp("treesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8632, end: 8671 } }) }
  get treesUrl() { return this.getProp("treesUrl") }
  set treesUrl(value) { this.setProp("treesUrl", value) }

  /** an address */
  // - its "statuses url" is text
  //   -- an address
  static { this.declareProp("statusesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8673, end: 8715 } }) }
  get statusesUrl() { return this.getProp("statusesUrl") }
  set statusesUrl(value) { this.setProp("statusesUrl", value) }

  /** an address */
  // - its "languages url" is text
  //   -- an address
  static { this.declareProp("languagesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8717, end: 8760 } }) }
  get languagesUrl() { return this.getProp("languagesUrl") }
  set languagesUrl(value) { this.setProp("languagesUrl", value) }

  /** an address */
  // - its "stargazers url" is text
  //   -- an address
  static { this.declareProp("stargazersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8762, end: 8806 } }) }
  get stargazersUrl() { return this.getProp("stargazersUrl") }
  set stargazersUrl(value) { this.setProp("stargazersUrl", value) }

  /** an address */
  // - its "contributors url" is text
  //   -- an address
  static { this.declareProp("contributorsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8808, end: 8854 } }) }
  get contributorsUrl() { return this.getProp("contributorsUrl") }
  set contributorsUrl(value) { this.setProp("contributorsUrl", value) }

  /** an address */
  // - its "subscribers url" is text
  //   -- an address
  static { this.declareProp("subscribersUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8856, end: 8901 } }) }
  get subscribersUrl() { return this.getProp("subscribersUrl") }
  set subscribersUrl(value) { this.setProp("subscribersUrl", value) }

  /** an address */
  // - its "subscription url" is text
  //   -- an address
  static { this.declareProp("subscriptionUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8903, end: 8949 } }) }
  get subscriptionUrl() { return this.getProp("subscriptionUrl") }
  set subscriptionUrl(value) { this.setProp("subscriptionUrl", value) }

  /** an address */
  // - its "commits url" is text
  //   -- an address
  static { this.declareProp("commitsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8951, end: 8992 } }) }
  get commitsUrl() { return this.getProp("commitsUrl") }
  set commitsUrl(value) { this.setProp("commitsUrl", value) }

  /** an address */
  // - its "git commits url" is text
  //   -- an address
  static { this.declareProp("gitCommitsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 8994, end: 9039 } }) }
  get gitCommitsUrl() { return this.getProp("gitCommitsUrl") }
  set gitCommitsUrl(value) { this.setProp("gitCommitsUrl", value) }

  /** an address */
  // - its "comments url" is text
  //   -- an address
  static { this.declareProp("commentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9041, end: 9083 } }) }
  get commentsUrl() { return this.getProp("commentsUrl") }
  set commentsUrl(value) { this.setProp("commentsUrl", value) }

  /** an address */
  // - its "issue comment url" is text
  //   -- an address
  static { this.declareProp("issueCommentUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9085, end: 9132 } }) }
  get issueCommentUrl() { return this.getProp("issueCommentUrl") }
  set issueCommentUrl(value) { this.setProp("issueCommentUrl", value) }

  /** an address */
  // - its "contents url" is text
  //   -- an address
  static { this.declareProp("contentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9134, end: 9176 } }) }
  get contentsUrl() { return this.getProp("contentsUrl") }
  set contentsUrl(value) { this.setProp("contentsUrl", value) }

  /** an address */
  // - its "compare url" is text
  //   -- an address
  static { this.declareProp("compareUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9178, end: 9219 } }) }
  get compareUrl() { return this.getProp("compareUrl") }
  set compareUrl(value) { this.setProp("compareUrl", value) }

  /** an address */
  // - its "merges url" is text
  //   -- an address
  static { this.declareProp("mergesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9221, end: 9261 } }) }
  get mergesUrl() { return this.getProp("mergesUrl") }
  set mergesUrl(value) { this.setProp("mergesUrl", value) }

  /** an address */
  // - its "archive url" is text
  //   -- an address
  static { this.declareProp("archiveUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9263, end: 9304 } }) }
  get archiveUrl() { return this.getProp("archiveUrl") }
  set archiveUrl(value) { this.setProp("archiveUrl", value) }

  /** an address */
  // - its "downloads url" is text
  //   -- an address
  static { this.declareProp("downloadsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9306, end: 9349 } }) }
  get downloadsUrl() { return this.getProp("downloadsUrl") }
  set downloadsUrl(value) { this.setProp("downloadsUrl", value) }

  /** an address */
  // - its "issues url" is text
  //   -- an address
  static { this.declareProp("issuesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9351, end: 9391 } }) }
  get issuesUrl() { return this.getProp("issuesUrl") }
  set issuesUrl(value) { this.setProp("issuesUrl", value) }

  /** an address */
  // - its "pulls url" is text
  //   -- an address
  static { this.declareProp("pullsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9393, end: 9432 } }) }
  get pullsUrl() { return this.getProp("pullsUrl") }
  set pullsUrl(value) { this.setProp("pullsUrl", value) }

  /** an address */
  // - its "milestones url" is text
  //   -- an address
  static { this.declareProp("milestonesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9434, end: 9478 } }) }
  get milestonesUrl() { return this.getProp("milestonesUrl") }
  set milestonesUrl(value) { this.setProp("milestonesUrl", value) }

  /** an address */
  // - its "notifications url" is text
  //   -- an address
  static { this.declareProp("notificationsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9480, end: 9527 } }) }
  get notificationsUrl() { return this.getProp("notificationsUrl") }
  set notificationsUrl(value) { this.setProp("notificationsUrl", value) }

  /** an address */
  // - its "labels url" is text
  //   -- an address
  static { this.declareProp("labelsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9529, end: 9569 } }) }
  get labelsUrl() { return this.getProp("labelsUrl") }
  set labelsUrl(value) { this.setProp("labelsUrl", value) }

  /** an address */
  // - its "releases url" is text
  //   -- an address
  static { this.declareProp("releasesUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9571, end: 9613 } }) }
  get releasesUrl() { return this.getProp("releasesUrl") }
  set releasesUrl(value) { this.setProp("releasesUrl", value) }

  /** an address */
  // - its "deployments url" is text
  //   -- an address
  static { this.declareProp("deploymentsUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9615, end: 9660 } }) }
  get deploymentsUrl() { return this.getProp("deploymentsUrl") }
  set deploymentsUrl(value) { this.setProp("deploymentsUrl", value) }

  // - its "created at" is a date
  static { this.declareProp("createdAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9662, end: 9688 } }) }
  get createdAt() { return this.getProp("createdAt") }
  set createdAt(value) { this.setProp("createdAt", value) }

  // - its "updated at" is a date
  static { this.declareProp("updatedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9690, end: 9716 } }) }
  get updatedAt() { return this.getProp("updatedAt") }
  set updatedAt(value) { this.setProp("updatedAt", value) }

  // - its "pushed at" is a date
  static { this.declareProp("pushedAt", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 9718, end: 9743 } }) }
  get pushedAt() { return this.getProp("pushedAt") }
  set pushedAt(value) { this.setProp("pushedAt", value) }

  // - its "git url" is text
  static { this.declareProp("gitUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9745, end: 9766 } }) }
  get gitUrl() { return this.getProp("gitUrl") }
  set gitUrl(value) { this.setProp("gitUrl", value) }

  // - its "ssh url" is text
  static { this.declareProp("sshUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9768, end: 9789 } }) }
  get sshUrl() { return this.getProp("sshUrl") }
  set sshUrl(value) { this.setProp("sshUrl", value) }

  /** an address */
  // - its "clone url" is text
  //   -- an address
  static { this.declareProp("cloneUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9791, end: 9830 } }) }
  get cloneUrl() { return this.getProp("cloneUrl") }
  set cloneUrl(value) { this.setProp("cloneUrl", value) }

  /** an address */
  // - its "svn url" is text
  //   -- an address
  static { this.declareProp("svnUrl", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9832, end: 9869 } }) }
  get svnUrl() { return this.getProp("svnUrl") }
  set svnUrl(value) { this.setProp("svnUrl", value) }

  // - its "homepage" is text
  static { this.declareProp("homepage", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9871, end: 9893 } }) }
  get homepage() { return this.getProp("homepage") }
  set homepage(value) { this.setProp("homepage", value) }

  // - its "size" is a number
  static { this.declareProp("size", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9895, end: 9917 } }) }
  get size() { return this.getProp("size") }
  set size(value) { this.setProp("size", value) }

  // - its "stargazers count" is a number
  static { this.declareProp("stargazersCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9919, end: 9953 } }) }
  get stargazersCount() { return this.getProp("stargazersCount") }
  set stargazersCount(value) { this.setProp("stargazersCount", value) }

  // - its "watchers count" is a number
  static { this.declareProp("watchersCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 9955, end: 9987 } }) }
  get watchersCount() { return this.getProp("watchersCount") }
  set watchersCount(value) { this.setProp("watchersCount", value) }

  // - its "language" is text
  static { this.declareProp("language", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 9989, end: 10011 } }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  // - its "issues" is yes or no, stored as "has_issues"
  static { this.declareProp("issues", { type: "choice", storedAs: "has_issues", declaredAt: { path: "/GitHub.api.spell", start: 10013, end: 10062 } }) }
  get issues() { return this.getProp("issues") }
  set issues(value) { this.setProp("issues", value) }

  // - its "projects" is yes or no, stored as "has_projects"
  static { this.declareProp("projects", { type: "choice", storedAs: "has_projects", declaredAt: { path: "/GitHub.api.spell", start: 10064, end: 10117 } }) }
  get projects() { return this.getProp("projects") }
  set projects(value) { this.setProp("projects", value) }

  // - its "downloads" is yes or no, stored as "has_downloads"
  static { this.declareProp("downloads", { type: "choice", storedAs: "has_downloads", declaredAt: { path: "/GitHub.api.spell", start: 10119, end: 10174 } }) }
  get downloads() { return this.getProp("downloads") }
  set downloads(value) { this.setProp("downloads", value) }

  // - its "wiki" is yes or no, stored as "has_wiki"
  static { this.declareProp("wiki", { type: "choice", storedAs: "has_wiki", declaredAt: { path: "/GitHub.api.spell", start: 10176, end: 10221 } }) }
  get wiki() { return this.getProp("wiki") }
  set wiki(value) { this.setProp("wiki", value) }

  // - its "pages" is yes or no, stored as "has_pages"
  static { this.declareProp("pages", { type: "choice", storedAs: "has_pages", declaredAt: { path: "/GitHub.api.spell", start: 10223, end: 10270 } }) }
  get pages() { return this.getProp("pages") }
  set pages(value) { this.setProp("pages", value) }

  // - its "discussions" is yes or no, stored as "has_discussions"
  static { this.declareProp("discussions", { type: "choice", storedAs: "has_discussions", declaredAt: { path: "/GitHub.api.spell", start: 10272, end: 10331 } }) }
  get discussions() { return this.getProp("discussions") }
  set discussions(value) { this.setProp("discussions", value) }

  // - its "forks count" is a number
  static { this.declareProp("forksCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10333, end: 10362 } }) }
  get forksCount() { return this.getProp("forksCount") }
  set forksCount(value) { this.setProp("forksCount", value) }

  // - its "archived" is yes or no
  static { this.declareProp("archived", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10364, end: 10391 } }) }
  get archived() { return this.getProp("archived") }
  set archived(value) { this.setProp("archived", value) }

  // - its "disabled" is yes or no
  static { this.declareProp("disabled", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10393, end: 10420 } }) }
  get disabled() { return this.getProp("disabled") }
  set disabled(value) { this.setProp("disabled", value) }

  // - its "open issues count" is a number
  static { this.declareProp("openIssuesCount", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10422, end: 10457 } }) }
  get openIssuesCount() { return this.getProp("openIssuesCount") }
  set openIssuesCount(value) { this.setProp("openIssuesCount", value) }

  // - its "license" is a license
  static { this.declareProp("license", { type: "License", declaredAt: { path: "/GitHub.api.spell", start: 10459, end: 10485 } }) }
  get license() { return this.getProp("license") }
  set license(value) { this.setProp("license", value) }

  // - its "allow forking" is yes or no
  static { this.declareProp("allowForking", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10487, end: 10519 } }) }
  get allowForking() { return this.getProp("allowForking") }
  set allowForking(value) { this.setProp("allowForking", value) }

  // - its "template" is yes or no, stored as "is_template"
  static { this.declareProp("template", { type: "choice", storedAs: "is_template", declaredAt: { path: "/GitHub.api.spell", start: 10521, end: 10573 } }) }
  get template() { return this.getProp("template") }
  set template(value) { this.setProp("template", value) }

  // - its "web commit signoff required" is yes or no
  static { this.declareProp("webCommitSignoffRequired", { type: "choice", declaredAt: { path: "/GitHub.api.spell", start: 10575, end: 10621 } }) }
  get webCommitSignoffRequired() { return this.getProp("webCommitSignoffRequired") }
  set webCommitSignoffRequired(value) { this.setProp("webCommitSignoffRequired", value) }

  // - its "pull requests" is yes or no, stored as "has_pull_requests"
  static { this.declareProp("pullRequests", { type: "choice", storedAs: "has_pull_requests", declaredAt: { path: "/GitHub.api.spell", start: 10623, end: 10686 } }) }
  get pullRequests() { return this.getProp("pullRequests") }
  set pullRequests(value) { this.setProp("pullRequests", value) }

  // - its "pull request creation policy" is text
  static { this.declareProp("pullRequestCreationPolicy", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10688, end: 10730 } }) }
  get pullRequestCreationPolicy() { return this.getProp("pullRequestCreationPolicy") }
  set pullRequestCreationPolicy(value) { this.setProp("pullRequestCreationPolicy", value) }

  // - its "topics" is a list of users
  static { this.declareProp("topics", { itemType: "User", init: () => new List({ instanceType: "User" }), declaredAt: { path: "/GitHub.api.spell", start: 10732, end: 10763 } }) }
  get topics() { return core.linked(this, "topics", User) }
  set topics(value) { this.setProp("topics", value) }

  // - its "visibility" is text
  static { this.declareProp("visibility", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10765, end: 10789 } }) }
  get visibility() { return this.getProp("visibility") }
  set visibility(value) { this.setProp("visibility", value) }

  // - its "forks" is a number
  static { this.declareProp("forks", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10791, end: 10814 } }) }
  get forks() { return this.getProp("forks") }
  set forks(value) { this.setProp("forks", value) }

  // - its "open issues" is a number
  static { this.declareProp("openIssues", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10816, end: 10845 } }) }
  get openIssues() { return this.getProp("openIssues") }
  set openIssues(value) { this.setProp("openIssues", value) }

  // - its "watchers" is a number
  static { this.declareProp("watchers", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10847, end: 10873 } }) }
  get watchers() { return this.getProp("watchers") }
  set watchers(value) { this.setProp("watchers", value) }

  // - its "default branch" is text
  static { this.declareProp("defaultBranch", { type: "text", declaredAt: { path: "/GitHub.api.spell", start: 10875, end: 10903 } }) }
  get defaultBranch() { return this.getProp("defaultBranch") }
  set defaultBranch(value) { this.setProp("defaultBranch", value) }

  // - its "permissions" is a permission
  static { this.declareProp("permissions", { type: "Permission", declaredAt: { path: "/GitHub.api.spell", start: 10905, end: 10938 } }) }
  get permissions() { return this.getProp("permissions") }
  set permissions(value) { this.setProp("permissions", value) }

  // - its "score" is a number
  static { this.declareProp("score", { type: "number", declaredAt: { path: "/GitHub.api.spell", start: 10940, end: 10963 } }) }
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
    times: ["created", "modified"], select: ["name", "fullName", "htmlUrl", "description", "createdAt", "stargazersCount", "language", "wiki"] }

  // - it lives in github
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 7804, end: 7822 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in github
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/GitHub.api.spell", start: 7804, end: 7822 } }) }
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
      at: "/users/{id}",
      fields: { id: "login" },
      searches: {
        param: "q",
        fields: [],
        at: "/search/users"
      }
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
  static { this.declareProp("authorKey", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1594, end: 1628 } }) }
  get authorKey() { return this.getProp("authorKey") }
  set authorKey(value) { this.setProp("authorKey", value) }

  // - its "authors" is a list of authors, loaded by author key
  static { this.declareProp("authors", { itemType: "Author", inPlaces: false, loadedBy: "authorKey", init: () => new List({ instanceType: "Author" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1630, end: 1686 } }) }
  get authors() { return core.linked(this, "authors", Author, "authorKey") }
  set authors(value) { core.setLinkedId(this, "authorKey", value) }

  // - its "author name" is a list of text
  static { this.declareProp("authorName", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 1688, end: 1723 } }) }
  get authorName() { return this.getProp("authorName") }
  set authorName(value) { this.setProp("authorName", value) }

  // - its "cover edition key" is text
  static { this.declareProp("coverEditionKey", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1725, end: 1756 } }) }
  get coverEditionKey() { return this.getProp("coverEditionKey") }
  set coverEditionKey(value) { this.setProp("coverEditionKey", value) }

  // - its "cover edition" is an edition, loaded by cover edition key
  static { this.declareProp("coverEdition", { type: "Edition", link: true, inPlaces: false, loadedBy: "coverEditionKey", declaredAt: { path: "/OpenLibrary.api.spell", start: 1758, end: 1820 } }) }
  get coverEdition() { return core.linked(this, "coverEdition", Edition, "coverEditionKey") }
  set coverEdition(value) { core.setLinkedId(this, "coverEditionKey", value) }

  // - its "cover height" is a number
  static { this.declareProp("coverHeight", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1822, end: 1852 } }) }
  get coverHeight() { return this.getProp("coverHeight") }
  set coverHeight(value) { this.setProp("coverHeight", value) }

  /** a picture's address */
  // - its "cover i" is text
  //   -- a picture's address
  static { this.declareProp("coverI", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1854, end: 1900 } }) }
  get coverI() { return this.getProp("coverI") }
  set coverI(value) { this.setProp("coverI", value) }

  // - its "cover width" is a number
  static { this.declareProp("coverWidth", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1902, end: 1931 } }) }
  get coverWidth() { return this.getProp("coverWidth") }
  set coverWidth(value) { this.setProp("coverWidth", value) }

  // - its "ebook access" is text
  static { this.declareProp("ebookAccess", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 1933, end: 1959 } }) }
  get ebookAccess() { return this.getProp("ebookAccess") }
  set ebookAccess(value) { this.setProp("ebookAccess", value) }

  // - its "edition count" is a number
  static { this.declareProp("editionCount", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1961, end: 1992 } }) }
  get editionCount() { return this.getProp("editionCount") }
  set editionCount(value) { this.setProp("editionCount", value) }

  // - its "first publish year" is a number
  static { this.declareProp("firstPublishYear", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 1994, end: 2030 } }) }
  get firstPublishYear() { return this.getProp("firstPublishYear") }
  set firstPublishYear(value) { this.setProp("firstPublishYear", value) }

  // - its "fulltext" is yes or no, stored as "has_fulltext"
  static { this.declareProp("fulltext", { type: "choice", storedAs: "has_fulltext", declaredAt: { path: "/OpenLibrary.api.spell", start: 2032, end: 2085 } }) }
  get fulltext() { return this.getProp("fulltext") }
  set fulltext(value) { this.setProp("fulltext", value) }

  // - its "ia" is a list of text
  static { this.declareProp("ia", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2087, end: 2113 } }) }
  get ia() { return this.getProp("ia") }
  set ia(value) { this.setProp("ia", value) }

  // - its "ia collection" is a list of text
  static { this.declareProp("iaCollection", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2115, end: 2152 } }) }
  get iaCollection() { return this.getProp("iaCollection") }
  set iaCollection(value) { this.setProp("iaCollection", value) }

  // - its "language" is a list of text
  static { this.declareProp("language", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2154, end: 2186 } }) }
  get language() { return this.getProp("language") }
  set language(value) { this.setProp("language", value) }

  // - its "lending edition s" is text
  static { this.declareProp("lendingEditionS", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2188, end: 2219 } }) }
  get lendingEditionS() { return this.getProp("lendingEditionS") }
  set lendingEditionS(value) { this.setProp("lendingEditionS", value) }

  // - its "lending identifier s" is text
  static { this.declareProp("lendingIdentifierS", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2221, end: 2255 } }) }
  get lendingIdentifierS() { return this.getProp("lendingIdentifierS") }
  set lendingIdentifierS(value) { this.setProp("lendingIdentifierS", value) }

  // - its "public scan b" is yes or no
  static { this.declareProp("publicScanB", { type: "choice", declaredAt: { path: "/OpenLibrary.api.spell", start: 2257, end: 2289 } }) }
  get publicScanB() { return this.getProp("publicScanB") }
  set publicScanB(value) { this.setProp("publicScanB", value) }

  // - its "editions" is a list of editions
  static { this.declareProp("editions", { itemType: "Edition", init: () => new List({ instanceType: "Edition" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2291, end: 2327 } }) }
  get editions() { return core.linked(this, "editions", Edition) }
  set editions(value) { this.setProp("editions", value) }

  // - its "series key" is a list of text
  static { this.declareProp("seriesKey", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2329, end: 2363 } }) }
  get seriesKey() { return this.getProp("seriesKey") }
  set seriesKey(value) { this.setProp("seriesKey", value) }

  // - its "series name" is a list of text
  static { this.declareProp("seriesName", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2365, end: 2400 } }) }
  get seriesName() { return this.getProp("seriesName") }
  set seriesName(value) { this.setProp("seriesName", value) }

  // - its "series position" is a list of text
  static { this.declareProp("seriesPosition", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2402, end: 2441 } }) }
  get seriesPosition() { return this.getProp("seriesPosition") }
  set seriesPosition(value) { this.setProp("seriesPosition", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2443, end: 2462 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "subtitle" is text
  static { this.declareProp("subtitle", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2464, end: 2486 } }) }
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
    times: ["created", "modified"], select: ["authorKey", "authorName", "coverI", "editionCount", "firstPublishYear", "language", "editions", "title"] }

  // - it lives in open library
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 1568, end: 1592 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in open library
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 1568, end: 1592 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}
core.describeAction(Book, "open", { title: "Open It", undoneAs: "Open It" })
core.describeAction(Book, "close", { title: "Close It", undoneAs: "Close It" })

export class Author extends Thing {
  // - its "links" is a list of links
  static { this.declareProp("links", { itemType: "Link", init: () => new List({ instanceType: "Link" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2538, end: 2568 } }) }
  get links() { return this.getProp("links") }
  set links(value) { this.setProp("links", value) }

  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", declaredAt: { path: "/OpenLibrary.api.spell", start: 2570, end: 2590 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "key" is text
  static { this.declareProp("key", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2592, end: 2609 } }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2611, end: 2629 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "source records" is a list of text
  static { this.declareProp("sourceRecords", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2631, end: 2669 } }) }
  get sourceRecords() { return this.getProp("sourceRecords") }
  set sourceRecords(value) { this.setProp("sourceRecords", value) }

  // - its "birth date" is text
  static { this.declareProp("birthDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2671, end: 2695 } }) }
  get birthDate() { return this.getProp("birthDate") }
  set birthDate(value) { this.setProp("birthDate", value) }

  // - its "bio" is text
  static { this.declareProp("bio", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2697, end: 2714 } }) }
  get bio() { return this.getProp("bio") }
  set bio(value) { this.setProp("bio", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2716, end: 2735 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "alternate names" is a list of text
  static { this.declareProp("alternateNames", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2737, end: 2776 } }) }
  get alternateNames() { return this.getProp("alternateNames") }
  set alternateNames(value) { this.setProp("alternateNames", value) }

  // - its "remote ids" is a remote id
  static { this.declareProp("remoteIds", { type: "RemoteId", declaredAt: { path: "/OpenLibrary.api.spell", start: 2778, end: 2809 } }) }
  get remoteIds() { return this.getProp("remoteIds") }
  set remoteIds(value) { this.setProp("remoteIds", value) }

  // - its "photos" is a list of numbers
  static { this.declareProp("photos", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 2811, end: 2844 } }) }
  get photos() { return this.getProp("photos") }
  set photos(value) { this.setProp("photos", value) }

  // - its "death date" is text
  static { this.declareProp("deathDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2846, end: 2870 } }) }
  get deathDate() { return this.getProp("deathDate") }
  set deathDate(value) { this.setProp("deathDate", value) }

  // - its "personal name" is text
  static { this.declareProp("personalName", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 2872, end: 2899 } }) }
  get personalName() { return this.getProp("personalName") }
  set personalName(value) { this.setProp("personalName", value) }

  // - its "latest revision" is a number
  static { this.declareProp("latestRevision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 2901, end: 2934 } }) }
  get latestRevision() { return this.getProp("latestRevision") }
  set latestRevision(value) { this.setProp("latestRevision", value) }

  // - its "revision" is a number
  static { this.declareProp("revision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 2936, end: 2962 } }) }
  get revision() { return this.getProp("revision") }
  set revision(value) { this.setProp("revision", value) }

  // - its "created" is a created
  static { this.declareProp("created", { type: "Created", declaredAt: { path: "/OpenLibrary.api.spell", start: 2964, end: 2990 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - its "last modified" is a last modified
  static { this.declareProp("lastModified", { type: "LastModified", declaredAt: { path: "/OpenLibrary.api.spell", start: 2992, end: 3030 } }) }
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
    times: ["modified"], select: ["type", "name", "birthDate", "bio", "title"] }

  // - it lives in open library
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 2512, end: 2536 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Edition extends Thing {
  // - its "type" is a type
  static { this.declareProp("type", { type: "Type", declaredAt: { path: "/OpenLibrary.api.spell", start: 3083, end: 3103 } }) }
  get type() { return this.getProp("type") }
  set type(value) { this.setProp("type", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3105, end: 3124 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "authors" is a list of edition authors
  static { this.declareProp("authors", { itemType: "EditionAuthor", init: () => new List({ instanceType: "EditionAuthor" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3126, end: 3168 } }) }
  get authors() { return this.getProp("authors") }
  set authors(value) { this.setProp("authors", value) }

  // - its "publish date" is text
  static { this.declareProp("publishDate", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3170, end: 3196 } }) }
  get publishDate() { return this.getProp("publishDate") }
  set publishDate(value) { this.setProp("publishDate", value) }

  // - its "source records" is a list of text
  static { this.declareProp("sourceRecords", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3198, end: 3236 } }) }
  get sourceRecords() { return this.getProp("sourceRecords") }
  set sourceRecords(value) { this.setProp("sourceRecords", value) }

  // - its "number of pages" is a number
  static { this.declareProp("numberOfPages", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3238, end: 3271 } }) }
  get numberOfPages() { return this.getProp("numberOfPages") }
  set numberOfPages(value) { this.setProp("numberOfPages", value) }

  // - its "publishers" is a list of text
  static { this.declareProp("publishers", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3273, end: 3307 } }) }
  get publishers() { return this.getProp("publishers") }
  set publishers(value) { this.setProp("publishers", value) }

  // - its "physical format" is text
  static { this.declareProp("physicalFormat", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3309, end: 3338 } }) }
  get physicalFormat() { return this.getProp("physicalFormat") }
  set physicalFormat(value) { this.setProp("physicalFormat", value) }

  // - its "notes" is a note
  static { this.declareProp("notes", { type: "Note", declaredAt: { path: "/OpenLibrary.api.spell", start: 3340, end: 3361 } }) }
  get notes() { return this.getProp("notes") }
  set notes(value) { this.setProp("notes", value) }

  // - its "full title" is text
  static { this.declareProp("fullTitle", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3363, end: 3387 } }) }
  get fullTitle() { return this.getProp("fullTitle") }
  set fullTitle(value) { this.setProp("fullTitle", value) }

  // - its "covers" is a list of numbers
  static { this.declareProp("covers", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3389, end: 3422 } }) }
  get covers() { return this.getProp("covers") }
  set covers(value) { this.setProp("covers", value) }

  // - its "works" is a list of works
  static { this.declareProp("works", { itemType: "Work", init: () => new List({ instanceType: "Work" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3424, end: 3454 } }) }
  get works() { return this.getProp("works") }
  set works(value) { this.setProp("works", value) }

  // - its "key" is text
  static { this.declareProp("key", { type: "text", declaredAt: { path: "/OpenLibrary.api.spell", start: 3456, end: 3473 } }) }
  get key() { return this.getProp("key") }
  set key(value) { this.setProp("key", value) }

  // - its "local id" is a list of text
  static { this.declareProp("localId", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/OpenLibrary.api.spell", start: 3475, end: 3507 } }) }
  get localId() { return this.getProp("localId") }
  set localId(value) { this.setProp("localId", value) }

  // - its "latest revision" is a number
  static { this.declareProp("latestRevision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3509, end: 3542 } }) }
  get latestRevision() { return this.getProp("latestRevision") }
  set latestRevision(value) { this.setProp("latestRevision", value) }

  // - its "revision" is a number
  static { this.declareProp("revision", { type: "number", declaredAt: { path: "/OpenLibrary.api.spell", start: 3544, end: 3570 } }) }
  get revision() { return this.getProp("revision") }
  set revision(value) { this.setProp("revision", value) }

  // - its "created" is a created
  static { this.declareProp("created", { type: "Created", declaredAt: { path: "/OpenLibrary.api.spell", start: 3572, end: 3598 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - its "last modified" is a last modified
  static { this.declareProp("lastModified", { type: "LastModified", declaredAt: { path: "/OpenLibrary.api.spell", start: 3600, end: 3638 } }) }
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
    times: ["modified"], select: ["type", "title", "authors", "publishDate", "publishers"] }

  // - it lives in open library
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenLibrary.api.spell", start: 3057, end: 3081 } }) }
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
  collections: {
    books: {
      at: "/search.json",
      searchedOnly: true,
      pictures: { coverI: "https://covers.openlibrary.org/b/id/{id}-M.jpg" }
    },
    authors: { at: "/authors/{id}.json" },
    editions: { at: "/books/{id}.json" }
  },
  listsUnder: { books: { editions: "{id}/editions.json" } }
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
  get found() { return core.waitedValue(this, "found", async () => {
    return core.filter(await core.savedThings(Book, { search: { title: this.search } }, "looks through"), (book) => core.includes(book.title, this.search))
  }, () => [this.search]) }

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
  static { this.declareProp("userId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1293, end: 1318 } }) }
  get userId() { return this.getProp("userId") }
  set userId(value) { this.setProp("userId", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1320, end: 1339 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1341, end: 1359 } }) }
  get body() { return this.getProp("body") }
  set body(value) { this.setProp("body", value) }

  // - its "comments" is a list of comments
  static { this.declareProp("comments", { itemType: "Comment", init: () => new List({ instanceType: "Comment" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1361, end: 1397 } }) }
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
    times: ["created", "modified"], select: ["userId", "title", "body", "comments"] }

  // - it lives in jsonplaceholder
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1264, end: 1291 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in jsonplaceholder
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1264, end: 1291 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Comment extends Thing {
  // - its "post id" is a number
  static { this.declareProp("postId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1452, end: 1477 } }) }
  get postId() { return this.getProp("postId") }
  set postId(value) { this.setProp("postId", value) }

  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1479, end: 1497 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1499, end: 1518 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "body" is text
  static { this.declareProp("body", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1520, end: 1538 } }) }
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
    times: ["created", "modified"], select: ["name", "email", "body"] }

  // - it lives in jsonplaceholder
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1423, end: 1450 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in jsonplaceholder
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1423, end: 1450 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class JsonplaceholderUser extends Thing {
  // - its "name" is text
  static { this.declareProp("name", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1606, end: 1624 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "username" is text
  static { this.declareProp("username", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1626, end: 1648 } }) }
  get username() { return this.getProp("username") }
  set username(value) { this.setProp("username", value) }

  // - its "email" is text
  static { this.declareProp("email", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1650, end: 1669 } }) }
  get email() { return this.getProp("email") }
  set email(value) { this.setProp("email", value) }

  // - its "address" is an address
  static { this.declareProp("address", { type: "Address", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1671, end: 1698 } }) }
  get address() { return this.getProp("address") }
  set address(value) { this.setProp("address", value) }

  // - its "phone" is text
  static { this.declareProp("phone", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1700, end: 1719 } }) }
  get phone() { return this.getProp("phone") }
  set phone(value) { this.setProp("phone", value) }

  // - its "website" is text
  static { this.declareProp("website", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1721, end: 1742 } }) }
  get website() { return this.getProp("website") }
  set website(value) { this.setProp("website", value) }

  // - its "company" is a company
  static { this.declareProp("company", { type: "Company", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1744, end: 1770 } }) }
  get company() { return this.getProp("company") }
  set company(value) { this.setProp("company", value) }

  // - its "posts" is a list of posts
  static { this.declareProp("posts", { itemType: "Post", init: () => new List({ instanceType: "Post" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1772, end: 1802 } }) }
  get posts() { return core.linked(this, "posts", Post) }
  set posts(value) { this.setProp("posts", value) }

  // - its "todos" is a list of todos
  static { this.declareProp("todos", { itemType: "Todo", init: () => new List({ instanceType: "Todo" }), declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1804, end: 1834 } }) }
  get todos() { return core.linked(this, "todos", Todo) }
  set todos(value) { this.setProp("todos", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#jsonplaceholder",
    collection: "jsonplaceholder_users",
    times: ["created", "modified"], select: ["name", "email", "posts", "todos"] }

  // - it lives in jsonplaceholder
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1577, end: 1604 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in jsonplaceholder
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1577, end: 1604 } }) }
  get modified() { return this.getProp("modified") }
  set modified(value) { this.setProp("modified", value) }
}

export class Todo extends Thing {
  // - its "user id" is a number
  static { this.declareProp("userId", { type: "number", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1886, end: 1911 } }) }
  get userId() { return this.getProp("userId") }
  set userId(value) { this.setProp("userId", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1913, end: 1932 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "completed" is yes or no
  static { this.declareProp("completed", { type: "choice", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1934, end: 1962 } }) }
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

  // - it lives in jsonplaceholder
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1857, end: 1884 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in jsonplaceholder
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/JSONPlaceholder.api.spell", start: 1857, end: 1884 } }) }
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
  collections: {
    posts: { at: "/posts" },
    comments: { at: "/comments" },
    jsonplaceholderUsers: { at: "/users" },
    todos: { filters: ["userId"], at: "/todos" }
  },
  listsUnder: { posts: { comments: "/posts/{id}/comments" }, jsonplaceholderUsers: { posts: "/users/{id}/posts", todos: "/users/{id}/todos" } }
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
  get person() { return core.waitedValue(this, "person", async () => {
    return await core.savedThingWithId(JsonplaceholderUser, 1)
  }) }

  /** Theirs, from every todo */
  static { this.declareProp("todos", { declaredAt: { path: "/JSONPlaceholder.spell", start: 644, end: 692 }, readsFrom: ["@spell/examples/PublicServers#jsonplaceholder"] }) }
  get todos() { return core.waitedValue(this, "todos", async (how) => {
    return await core.savedThings(Todo, { filter: { userId: 1 } }, how)
  }) }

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
  static { this.declareProp("latitude", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1320, end: 1346 } }) }
  get latitude() { return this.getProp("latitude") }
  set latitude(value) { this.setProp("latitude", value) }

  // - its "longitude" is a number
  static { this.declareProp("longitude", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1348, end: 1375 } }) }
  get longitude() { return this.getProp("longitude") }
  set longitude(value) { this.setProp("longitude", value) }

  // - its "generationtime ms" is a number
  static { this.declareProp("generationtimeMs", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1377, end: 1412 } }) }
  get generationtimeMs() { return this.getProp("generationtimeMs") }
  set generationtimeMs(value) { this.setProp("generationtimeMs", value) }

  // - its "utc offset seconds" is a number
  static { this.declareProp("utcOffsetSeconds", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1414, end: 1450 } }) }
  get utcOffsetSeconds() { return this.getProp("utcOffsetSeconds") }
  set utcOffsetSeconds(value) { this.setProp("utcOffsetSeconds", value) }

  // - its "timezone" is text
  static { this.declareProp("timezone", { type: "text", declaredAt: { path: "/OpenMeteo.api.spell", start: 1452, end: 1474 } }) }
  get timezone() { return this.getProp("timezone") }
  set timezone(value) { this.setProp("timezone", value) }

  // - its "timezone abbreviation" is text
  static { this.declareProp("timezoneAbbreviation", { type: "text", declaredAt: { path: "/OpenMeteo.api.spell", start: 1476, end: 1511 } }) }
  get timezoneAbbreviation() { return this.getProp("timezoneAbbreviation") }
  set timezoneAbbreviation(value) { this.setProp("timezoneAbbreviation", value) }

  // - its "elevation" is a number
  static { this.declareProp("elevation", { type: "number", declaredAt: { path: "/OpenMeteo.api.spell", start: 1513, end: 1540 } }) }
  get elevation() { return this.getProp("elevation") }
  set elevation(value) { this.setProp("elevation", value) }

  // - its "hours" is a list of hours, stored as "hourly"
  static { this.declareProp("hours", { itemType: "Hour", storedAs: "hourly", init: () => new List({ instanceType: "Hour" }), declaredAt: { path: "/OpenMeteo.api.spell", start: 1542, end: 1592 } }) }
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
    times: ["created", "modified"], select: ["latitude", "longitude", "timezone", "hours"] }

  // - it lives in open meteo
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/OpenMeteo.api.spell", start: 1296, end: 1318 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in open meteo
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/OpenMeteo.api.spell", start: 1296, end: 1318 } }) }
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
  get forecasts() { return core.waitedValue(this, "forecasts", async (how) => {
    return await core.savedThings(Forecast, { filter: { latitude: this.city?.latitude, longitude: this.city?.longitude } }, how)
  }, () => [this.city]) }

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
  static { this.declareProp("highlight", { type: "choice", storedAs: "isHighlight", declaredAt: { path: "/MetMuseum.api.spell", start: 1517, end: 1570 } }) }
  get highlight() { return this.getProp("highlight") }
  set highlight(value) { this.setProp("highlight", value) }

  // - its "accession number" is text
  static { this.declareProp("accessionNumber", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1572, end: 1602 } }) }
  get accessionNumber() { return this.getProp("accessionNumber") }
  set accessionNumber(value) { this.setProp("accessionNumber", value) }

  // - its "accession year" is a number
  static { this.declareProp("accessionYear", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 1604, end: 1636 } }) }
  get accessionYear() { return this.getProp("accessionYear") }
  set accessionYear(value) { this.setProp("accessionYear", value) }

  // - its "public domain" is yes or no, stored as "isPublicDomain"
  static { this.declareProp("publicDomain", { type: "choice", storedAs: "isPublicDomain", declaredAt: { path: "/MetMuseum.api.spell", start: 1638, end: 1698 } }) }
  get publicDomain() { return this.getProp("publicDomain") }
  set publicDomain(value) { this.setProp("publicDomain", value) }

  /** an address */
  // - its "primary image" is text
  //   -- an address
  static { this.declareProp("primaryImage", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1700, end: 1743 } }) }
  get primaryImage() { return this.getProp("primaryImage") }
  set primaryImage(value) { this.setProp("primaryImage", value) }

  /** an address */
  // - its "primary image small" is text
  //   -- an address
  static { this.declareProp("primaryImageSmall", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1745, end: 1794 } }) }
  get primaryImageSmall() { return this.getProp("primaryImageSmall") }
  set primaryImageSmall(value) { this.setProp("primaryImageSmall", value) }

  // - its "additional images" is a list of text
  static { this.declareProp("additionalImages", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/MetMuseum.api.spell", start: 1796, end: 1837 } }) }
  get additionalImages() { return this.getProp("additionalImages") }
  set additionalImages(value) { this.setProp("additionalImages", value) }

  // - its "constituents" is a list of constituents
  static { this.declareProp("constituents", { itemType: "Constituent", init: () => new List({ instanceType: "Constituent" }), declaredAt: { path: "/MetMuseum.api.spell", start: 1839, end: 1883 } }) }
  get constituents() { return this.getProp("constituents") }
  set constituents(value) { this.setProp("constituents", value) }

  // - its "department" is text
  static { this.declareProp("department", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1885, end: 1909 } }) }
  get department() { return this.getProp("department") }
  set department(value) { this.setProp("department", value) }

  // - its "object name" is text
  static { this.declareProp("objectName", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1911, end: 1936 } }) }
  get objectName() { return this.getProp("objectName") }
  set objectName(value) { this.setProp("objectName", value) }

  // - its "title" is text
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1938, end: 1957 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "culture" is text
  static { this.declareProp("culture", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1959, end: 1980 } }) }
  get culture() { return this.getProp("culture") }
  set culture(value) { this.setProp("culture", value) }

  // - its "period" is text
  static { this.declareProp("period", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 1982, end: 2002 } }) }
  get period() { return this.getProp("period") }
  set period(value) { this.setProp("period", value) }

  // - its "dynasty" is text
  static { this.declareProp("dynasty", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2004, end: 2025 } }) }
  get dynasty() { return this.getProp("dynasty") }
  set dynasty(value) { this.setProp("dynasty", value) }

  // - its "reign" is text
  static { this.declareProp("reign", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2027, end: 2046 } }) }
  get reign() { return this.getProp("reign") }
  set reign(value) { this.setProp("reign", value) }

  // - its "portfolio" is text
  static { this.declareProp("portfolio", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2048, end: 2071 } }) }
  get portfolio() { return this.getProp("portfolio") }
  set portfolio(value) { this.setProp("portfolio", value) }

  // - its "artist role" is text
  static { this.declareProp("artistRole", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2073, end: 2098 } }) }
  get artistRole() { return this.getProp("artistRole") }
  set artistRole(value) { this.setProp("artistRole", value) }

  // - its "artist prefix" is text
  static { this.declareProp("artistPrefix", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2100, end: 2127 } }) }
  get artistPrefix() { return this.getProp("artistPrefix") }
  set artistPrefix(value) { this.setProp("artistPrefix", value) }

  // - its "artist display name" is text
  static { this.declareProp("artistDisplayName", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2129, end: 2162 } }) }
  get artistDisplayName() { return this.getProp("artistDisplayName") }
  set artistDisplayName(value) { this.setProp("artistDisplayName", value) }

  // - its "artist display bio" is text
  static { this.declareProp("artistDisplayBio", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2164, end: 2196 } }) }
  get artistDisplayBio() { return this.getProp("artistDisplayBio") }
  set artistDisplayBio(value) { this.setProp("artistDisplayBio", value) }

  // - its "artist suffix" is text
  static { this.declareProp("artistSuffix", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2198, end: 2225 } }) }
  get artistSuffix() { return this.getProp("artistSuffix") }
  set artistSuffix(value) { this.setProp("artistSuffix", value) }

  // - its "artist alpha sort" is text
  static { this.declareProp("artistAlphaSort", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2227, end: 2258 } }) }
  get artistAlphaSort() { return this.getProp("artistAlphaSort") }
  set artistAlphaSort(value) { this.setProp("artistAlphaSort", value) }

  // - its "artist nationality" is text
  static { this.declareProp("artistNationality", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2260, end: 2292 } }) }
  get artistNationality() { return this.getProp("artistNationality") }
  set artistNationality(value) { this.setProp("artistNationality", value) }

  // - its "artist begin date" is a number
  static { this.declareProp("artistBeginDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2294, end: 2329 } }) }
  get artistBeginDate() { return this.getProp("artistBeginDate") }
  set artistBeginDate(value) { this.setProp("artistBeginDate", value) }

  // - its "artist end date" is a number
  static { this.declareProp("artistEndDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2331, end: 2364 } }) }
  get artistEndDate() { return this.getProp("artistEndDate") }
  set artistEndDate(value) { this.setProp("artistEndDate", value) }

  // - its "artist gender" is text
  static { this.declareProp("artistGender", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2366, end: 2393 } }) }
  get artistGender() { return this.getProp("artistGender") }
  set artistGender(value) { this.setProp("artistGender", value) }

  /** an address */
  // - its "artist wikidata url" is text
  //   -- an address
  static { this.declareProp("artistWikidataUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2395, end: 2444 } }) }
  get artistWikidataUrl() { return this.getProp("artistWikidataUrl") }
  set artistWikidataUrl(value) { this.setProp("artistWikidataUrl", value) }

  /** an address */
  // - its "artist ulan url" is text
  //   -- an address
  static { this.declareProp("artistUlanUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2446, end: 2491 } }) }
  get artistUlanUrl() { return this.getProp("artistUlanUrl") }
  set artistUlanUrl(value) { this.setProp("artistUlanUrl", value) }

  // - its "object date" is text
  static { this.declareProp("objectDate", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2493, end: 2518 } }) }
  get objectDate() { return this.getProp("objectDate") }
  set objectDate(value) { this.setProp("objectDate", value) }

  // - its "object begin date" is a number
  static { this.declareProp("objectBeginDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2520, end: 2555 } }) }
  get objectBeginDate() { return this.getProp("objectBeginDate") }
  set objectBeginDate(value) { this.setProp("objectBeginDate", value) }

  // - its "object end date" is a number
  static { this.declareProp("objectEndDate", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 2557, end: 2590 } }) }
  get objectEndDate() { return this.getProp("objectEndDate") }
  set objectEndDate(value) { this.setProp("objectEndDate", value) }

  // - its "medium" is text
  static { this.declareProp("medium", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2592, end: 2612 } }) }
  get medium() { return this.getProp("medium") }
  set medium(value) { this.setProp("medium", value) }

  // - its "dimensions" is text
  static { this.declareProp("dimensions", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2614, end: 2638 } }) }
  get dimensions() { return this.getProp("dimensions") }
  set dimensions(value) { this.setProp("dimensions", value) }

  // - its "measurements" is a list of measurements
  static { this.declareProp("measurements", { itemType: "Measurement", init: () => new List({ instanceType: "Measurement" }), declaredAt: { path: "/MetMuseum.api.spell", start: 2640, end: 2684 } }) }
  get measurements() { return this.getProp("measurements") }
  set measurements(value) { this.setProp("measurements", value) }

  // - its "credit line" is text
  static { this.declareProp("creditLine", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2686, end: 2711 } }) }
  get creditLine() { return this.getProp("creditLine") }
  set creditLine(value) { this.setProp("creditLine", value) }

  // - its "geography type" is text
  static { this.declareProp("geographyType", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2713, end: 2741 } }) }
  get geographyType() { return this.getProp("geographyType") }
  set geographyType(value) { this.setProp("geographyType", value) }

  // - its "city" is text
  static { this.declareProp("city", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2743, end: 2761 } }) }
  get city() { return this.getProp("city") }
  set city(value) { this.setProp("city", value) }

  // - its "state" is text
  static { this.declareProp("state", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2763, end: 2782 } }) }
  get state() { return this.getProp("state") }
  set state(value) { this.setProp("state", value) }

  // - its "county" is text
  static { this.declareProp("county", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2784, end: 2804 } }) }
  get county() { return this.getProp("county") }
  set county(value) { this.setProp("county", value) }

  // - its "country" is text
  static { this.declareProp("country", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2806, end: 2827 } }) }
  get country() { return this.getProp("country") }
  set country(value) { this.setProp("country", value) }

  // - its "region" is text
  static { this.declareProp("region", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2829, end: 2849 } }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  // - its "subregion" is text
  static { this.declareProp("subregion", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2851, end: 2874 } }) }
  get subregion() { return this.getProp("subregion") }
  set subregion(value) { this.setProp("subregion", value) }

  // - its "locale" is text
  static { this.declareProp("locale", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2876, end: 2896 } }) }
  get locale() { return this.getProp("locale") }
  set locale(value) { this.setProp("locale", value) }

  // - its "locus" is text
  static { this.declareProp("locus", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2898, end: 2917 } }) }
  get locus() { return this.getProp("locus") }
  set locus(value) { this.setProp("locus", value) }

  // - its "excavation" is text
  static { this.declareProp("excavation", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2919, end: 2943 } }) }
  get excavation() { return this.getProp("excavation") }
  set excavation(value) { this.setProp("excavation", value) }

  // - its "river" is text
  static { this.declareProp("river", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2945, end: 2964 } }) }
  get river() { return this.getProp("river") }
  set river(value) { this.setProp("river", value) }

  // - its "classification" is text
  static { this.declareProp("classification", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2966, end: 2994 } }) }
  get classification() { return this.getProp("classification") }
  set classification(value) { this.setProp("classification", value) }

  // - its "rights and reproduction" is text
  static { this.declareProp("rightsAndReproduction", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 2996, end: 3033 } }) }
  get rightsAndReproduction() { return this.getProp("rightsAndReproduction") }
  set rightsAndReproduction(value) { this.setProp("rightsAndReproduction", value) }

  // - its "link resource" is text
  static { this.declareProp("linkResource", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3035, end: 3062 } }) }
  get linkResource() { return this.getProp("linkResource") }
  set linkResource(value) { this.setProp("linkResource", value) }

  // - its "metadata date" is a date
  static { this.declareProp("metadataDate", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 3064, end: 3093 } }) }
  get metadataDate() { return this.getProp("metadataDate") }
  set metadataDate(value) { this.setProp("metadataDate", value) }

  // - its "repository" is text
  static { this.declareProp("repository", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3095, end: 3119 } }) }
  get repository() { return this.getProp("repository") }
  set repository(value) { this.setProp("repository", value) }

  /** an address */
  // - its "object url" is text, stored as "objectURL"
  //   -- an address
  static { this.declareProp("objectUrl", { type: "text", storedAs: "objectURL", declaredAt: { path: "/MetMuseum.api.spell", start: 3121, end: 3184 } }) }
  get objectUrl() { return this.getProp("objectUrl") }
  set objectUrl(value) { this.setProp("objectUrl", value) }

  // - its "tags" is a list of tags
  static { this.declareProp("tags", { itemType: "Tag", init: () => new List({ instanceType: "Tag" }), declaredAt: { path: "/MetMuseum.api.spell", start: 3186, end: 3214 } }) }
  get tags() { return this.getProp("tags") }
  set tags(value) { this.setProp("tags", value) }

  /** an address */
  // - its "object wikidata url" is text
  //   -- an address
  static { this.declareProp("objectWikidataUrl", { type: "text", declaredAt: { path: "/MetMuseum.api.spell", start: 3216, end: 3265 } }) }
  get objectWikidataUrl() { return this.getProp("objectWikidataUrl") }
  set objectWikidataUrl(value) { this.setProp("objectWikidataUrl", value) }

  // - its "timeline work" is yes or no, stored as "isTimelineWork"
  static { this.declareProp("timelineWork", { type: "choice", storedAs: "isTimelineWork", declaredAt: { path: "/MetMuseum.api.spell", start: 3267, end: 3327 } }) }
  get timelineWork() { return this.getProp("timelineWork") }
  set timelineWork(value) { this.setProp("timelineWork", value) }

  // - its "gallery number" is a number
  static { this.declareProp("galleryNumber", { type: "number", declaredAt: { path: "/MetMuseum.api.spell", start: 3329, end: 3361 } }) }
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
    times: ["created", "modified"], select: ["primaryImageSmall", "department", "title", "artistDisplayName", "objectDate", "medium", "dimensions", "creditLine", "city", "state", "region", "objectUrl"] }

  // - it lives in met museum
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 1493, end: 1515 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in met museum
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/MetMuseum.api.spell", start: 1493, end: 1515 } }) }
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
  get found() { return core.waitedValue(this, "found", async (how) => {
    return await core.savedThings(Artwork, { search: { "*": this.search } }, how)
  }, () => [this.search]) }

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
  static { this.declareProp("name", { type: "Name", declaredAt: { path: "/RestCountries.api.spell", start: 1130, end: 1150 } }) }
  get name() { return this.getProp("name") }
  set name(value) { this.setProp("name", value) }

  // - its "tld" is a list of text
  static { this.declareProp("tld", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1152, end: 1179 } }) }
  get tld() { return this.getProp("tld") }
  set tld(value) { this.setProp("tld", value) }

  // - its "cca2" is text
  static { this.declareProp("cca2", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1181, end: 1199 } }) }
  get cca2() { return this.getProp("cca2") }
  set cca2(value) { this.setProp("cca2", value) }

  // - its "ccn3" is text
  static { this.declareProp("ccn3", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1201, end: 1219 } }) }
  get ccn3() { return this.getProp("ccn3") }
  set ccn3(value) { this.setProp("ccn3", value) }

  // - its "cca3" is text
  static { this.declareProp("cca3", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1221, end: 1239 } }) }
  get cca3() { return this.getProp("cca3") }
  set cca3(value) { this.setProp("cca3", value) }

  // - its "cioc" is text
  static { this.declareProp("cioc", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1241, end: 1259 } }) }
  get cioc() { return this.getProp("cioc") }
  set cioc(value) { this.setProp("cioc", value) }

  // - its "independent" is yes or no
  static { this.declareProp("independent", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1261, end: 1291 } }) }
  get independent() { return this.getProp("independent") }
  set independent(value) { this.setProp("independent", value) }

  // - its "status" is text
  static { this.declareProp("status", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1293, end: 1313 } }) }
  get status() { return this.getProp("status") }
  set status(value) { this.setProp("status", value) }

  // - its "un member" is yes or no
  static { this.declareProp("unMember", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1315, end: 1343 } }) }
  get unMember() { return this.getProp("unMember") }
  set unMember(value) { this.setProp("unMember", value) }

  // - its "un regional group" is text
  static { this.declareProp("unRegionalGroup", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1345, end: 1376 } }) }
  get unRegionalGroup() { return this.getProp("unRegionalGroup") }
  set unRegionalGroup(value) { this.setProp("unRegionalGroup", value) }

  // - its "currencies" is a list of currencies
  static { this.declareProp("currencies", { itemType: "Currency", init: () => new List({ instanceType: "Currency" }), declaredAt: { path: "/RestCountries.api.spell", start: 1378, end: 1418 } }) }
  get currencies() { return this.getProp("currencies") }
  set currencies(value) { this.setProp("currencies", value) }

  // - its "idd" is an idd
  static { this.declareProp("idd", { type: "Idd", declaredAt: { path: "/RestCountries.api.spell", start: 1420, end: 1439 } }) }
  get idd() { return this.getProp("idd") }
  set idd(value) { this.setProp("idd", value) }

  // - its "capital" is a list of text
  static { this.declareProp("capital", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1441, end: 1472 } }) }
  get capital() { return this.getProp("capital") }
  set capital(value) { this.setProp("capital", value) }

  // - its "alt spellings" is a list of text
  static { this.declareProp("altSpellings", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1474, end: 1511 } }) }
  get altSpellings() { return this.getProp("altSpellings") }
  set altSpellings(value) { this.setProp("altSpellings", value) }

  // - its "region" is text
  static { this.declareProp("region", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1513, end: 1533 } }) }
  get region() { return this.getProp("region") }
  set region(value) { this.setProp("region", value) }

  // - its "subregion" is text
  static { this.declareProp("subregion", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1535, end: 1558 } }) }
  get subregion() { return this.getProp("subregion") }
  set subregion(value) { this.setProp("subregion", value) }

  // - its "languages" is a list of languages
  static { this.declareProp("languages", { itemType: "Language", init: () => new List({ instanceType: "Language" }), declaredAt: { path: "/RestCountries.api.spell", start: 1560, end: 1598 } }) }
  get languages() { return this.getProp("languages") }
  set languages(value) { this.setProp("languages", value) }

  // - its "translations" is a list of translations
  static { this.declareProp("translations", { itemType: "Translation", init: () => new List({ instanceType: "Translation" }), declaredAt: { path: "/RestCountries.api.spell", start: 1600, end: 1644 } }) }
  get translations() { return this.getProp("translations") }
  set translations(value) { this.setProp("translations", value) }

  // - its "latlng" is a list of numbers
  static { this.declareProp("latlng", { itemType: "number", init: () => new List({ instanceType: "number" }), declaredAt: { path: "/RestCountries.api.spell", start: 1646, end: 1679 } }) }
  get latlng() { return this.getProp("latlng") }
  set latlng(value) { this.setProp("latlng", value) }

  // - its "landlocked" is yes or no
  static { this.declareProp("landlocked", { type: "choice", declaredAt: { path: "/RestCountries.api.spell", start: 1681, end: 1710 } }) }
  get landlocked() { return this.getProp("landlocked") }
  set landlocked(value) { this.setProp("landlocked", value) }

  // - its "borders" is a list of text
  static { this.declareProp("borders", { itemType: "text", init: () => new List({ instanceType: "text" }), declaredAt: { path: "/RestCountries.api.spell", start: 1712, end: 1743 } }) }
  get borders() { return this.getProp("borders") }
  set borders(value) { this.setProp("borders", value) }

  // - its "area" is a number
  static { this.declareProp("area", { type: "number", declaredAt: { path: "/RestCountries.api.spell", start: 1745, end: 1767 } }) }
  get area() { return this.getProp("area") }
  set area(value) { this.setProp("area", value) }

  // - its "flag" is text
  static { this.declareProp("flag", { type: "text", declaredAt: { path: "/RestCountries.api.spell", start: 1769, end: 1787 } }) }
  get flag() { return this.getProp("flag") }
  set flag(value) { this.setProp("flag", value) }

  // - its "demonyms" is a demonym
  static { this.declareProp("demonyms", { type: "Demonym", declaredAt: { path: "/RestCountries.api.spell", start: 1789, end: 1816 } }) }
  get demonyms() { return this.getProp("demonyms") }
  set demonyms(value) { this.setProp("demonyms", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#rest_countries",
    collection: "countries",
    times: ["created", "modified"], select: ["name", "currencies", "capital", "region", "languages", "translations", "flag"] }

  // - it lives in rest countries
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/RestCountries.api.spell", start: 1102, end: 1128 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in rest countries
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/RestCountries.api.spell", start: 1102, end: 1128 } }) }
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
  get countries() { return core.waitedValue(this, "countries", async () => {
    return core.sortedBy(core.filter(await core.savedThings(Country, {}, "looks through"), (country) => country.region === this.region), (item) => item.name?.common)
  }, () => [this.region]) }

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
  static { this.declareProp("title", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 819, end: 838 } }) }
  get title() { return this.getProp("title") }
  set title(value) { this.setProp("title", value) }

  // - its "user" is text
  static { this.declareProp("user", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 840, end: 858 } }) }
  get user() { return this.getProp("user") }
  set user(value) { this.setProp("user", value) }

  // - its "comment" is text
  static { this.declareProp("comment", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 860, end: 881 } }) }
  get comment() { return this.getProp("comment") }
  set comment(value) { this.setProp("comment", value) }

  /** which wiki it was made on:  `enwiki` is English Wikipedia */
  // - its "wiki" is text
  //   -- which wiki it was made on: `enwiki` is English Wikipedia
  static { this.declareProp("wiki", { type: "text", declaredAt: { path: "/Wikipedia.api.spell", start: 883, end: 964 } }) }
  get wiki() { return this.getProp("wiki") }
  set wiki(value) { this.setProp("wiki", value) }

  static savedIn = {
    place: "@spell/examples/PublicServers#wikipedia",
    collection: "recent_changes",
    times: ["created", "modified"], select: ["title", "user", "comment", "wiki"] }

  // - it lives in wikipedia
  static { this.declareProp("created", { type: "date", declaredAt: { path: "/Wikipedia.api.spell", start: 796, end: 817 } }) }
  get created() { return this.getProp("created") }
  set created(value) { this.setProp("created", value) }

  // - it lives in wikipedia
  static { this.declareProp("modified", { type: "date", declaredAt: { path: "/Wikipedia.api.spell", start: 796, end: 817 } }) }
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
  get edits() { return core.waitedValue(this, "edits", async () => {
    return core.sortedBy(core.filter(await core.savedThings(RecentChange, {}, "looks through"), (recentchange) => recentchange.wiki === "enwiki"), (item) => core.descending(item.id))
  }) }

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
core.heading("Public Servers")
////////////////////
// ## Public Servers
////////////////////
// Servers other people run, each read through the Spell `spell place ingest` wrote for it, untouched:  each a page of its own, on a tab, in one centred column.
// The tab chosen, and each page's search, are kept in the page's address (`?server=met&art=van+gogh`), so Back steps through them.
// GitHub's is first, then Open Library's, then JSONPlaceholder's, which takes writes, then Open-Meteo's, the weather, then the Met Museum's artworks, then REST Countries', every country, then Wikipedia's edits, live.

export class PublicServer extends App {
  static elementTag = core.defineElement(this, "test-project", "App")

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
            h("ui-tab", { label: "Wikipedia", value: "wikipedia" })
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
  }
}
export const publicServers = new PublicServer()
// -----------
if (!core.isCarryingOver) publicServers.start()
