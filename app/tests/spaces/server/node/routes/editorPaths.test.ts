import { describe, expect, test } from "vite-plus/test"

import { editorPageFor, previewRedirectFor } from "spell/app/spaces/server/node/routes/editorPaths"

describe("editorPageFor():  the page an address opens (epic `spell-main` P3:  one address, one page)", () => {
  test("the editor for every /run/ address, a site's page or a file of it;  Preview's page for every /preview/ one", () => {
    expect(editorPageFor("/run/@spell/examples/Solitaire")).toBe("index.html")
    expect(editorPageFor("/run/@spell/examples/StarWarsSite/films/4")).toBe("index.html")
    expect(editorPageFor("/run/owen@spell/dashboard/home.spell")).toBe("index.html")
    expect(editorPageFor("/run/@acme/console/hardware/systems/av1/instance/3")).toBe("index.html")
    expect(editorPageFor("/preview/@spell/examples/Solitaire")).toBe("preview.html")
    expect(editorPageFor("/preview/@spell/examples/StarWarsSite/films/4")).toBe("preview.html")
    expect(editorPageFor("/preview/owen@spell/dashboard/home.spell?order=-name")).toBe("preview.html")
    expect(editorPageFor("/preview/")).toBe("index.html")
    expect(editorPageFor("/run/")).toBe("index.html")
    expect(editorPageFor("/edit/@spell/examples/Solitaire")).toBe("index.html")
    expect(editorPageFor("/previews/x")).toBe("index.html")
    expect(editorPageFor("/")).toBe("index.html")
  })

  test("the query never changes the page:  `?editor` and `?preview` are the editor at /run/", () => {
    expect(editorPageFor("/run/@spell/examples/Solitaire?editor")).toBe("index.html")
    expect(editorPageFor("/run/@spell/examples/Solitaire?x=1")).toBe("index.html")
    expect(editorPageFor("/run/@spell/examples/Solitaire?preview")).toBe("index.html")
  })

  test("an org group's own address:  Preview's page when the group holds its own page;  /run/ is the editor (P47)", () => {
    const folders = {
      isGroup: (group: string) => ["@acme/org-spell", "@acme/portal"].includes(group),
      hasOwnPage: (group: string) => group === "@acme/portal"
    }
    expect(editorPageFor("/@acme/portal", folders)).toBe("preview.html")
    expect(editorPageFor("/@acme/portal/", folders)).toBe("preview.html")
    expect(editorPageFor("/run/@acme/portal", folders)).toBe("index.html")
    expect(editorPageFor("/@acme/org-spell", folders)).toBe("index.html")
    expect(editorPageFor("/run/@acme/org-spell", folders)).toBe("index.html")
    expect(editorPageFor("/run/@acme", folders)).toBe("index.html")
    expect(editorPageFor("/@acme", folders)).toBe("index.html")
    expect(editorPageFor("/run/@acme/org-spell/dashboard", folders)).toBe("index.html")
    expect(editorPageFor("/edit/@acme/portal", folders)).toBe("index.html")
    expect(editorPageFor("/@acme/portal")).toBe("index.html")
  })
})

describe("previewRedirectFor():  an old Preview link, `/run/...?preview`, goes to /preview/", () => {
  test("the same address under /preview/, the site's own query kept", () => {
    expect(previewRedirectFor("/run/@spell/examples/Solitaire?preview")).toBe("/preview/@spell/examples/Solitaire")
    expect(previewRedirectFor("/run/@spell/examples/StarWarsSite/films/4?order=-name&preview")).toBe(
      "/preview/@spell/examples/StarWarsSite/films/4?order=-name"
    )
    expect(previewRedirectFor("/run/@spell/examples/StarWarsSite/films?preview=1&x=2")).toBe(
      "/preview/@spell/examples/StarWarsSite/films?x=2"
    )
  })

  test("no redirect for any other address", () => {
    expect(previewRedirectFor("/run/@spell/examples/Solitaire")).toBeUndefined()
    expect(previewRedirectFor("/run/@spell/examples/Solitaire?previews")).toBeUndefined()
    expect(previewRedirectFor("/run/@spell/examples/Solitaire?editor")).toBeUndefined()
    expect(previewRedirectFor("/edit/@spell/examples/Solitaire?preview")).toBeUndefined()
    expect(previewRedirectFor("/preview/@spell/examples/Solitaire?preview")).toBeUndefined()
    expect(previewRedirectFor("/run/?preview")).toBeUndefined()
  })
})
