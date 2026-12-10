import { describe, expect, test } from "vite-plus/test"

import { isThisMachine } from "spell/util/thisMachine"

describe("isThisMachine()", () => {
  test("any name for this machine:  all of `127.x`, `localhost`, `*.localhost`, `[::1]`", () => {
    for (const host of ["127.0.0.1", "127.1.2.3", "localhost", "seo.localhost", "a.b.localhost", "[::1]"]) {
      expect(isThisMachine(host), host).toBe(true)
    }
  })

  test("`exact`:  only `127.0.0.1`, `localhost` and `[::1]`", () => {
    for (const host of ["127.0.0.1", "localhost", "[::1]"]) expect(isThisMachine(host, { exact: true }), host).toBe(true)
    for (const host of ["127.1.2.3", "seo.localhost"]) expect(isThisMachine(host, { exact: true }), host).toBe(false)
  })

  test("anywhere else isn't", () => {
    for (const host of ["example.com", "localhost.example.com", "127.0.0.1.example.com", "128.0.0.1", "::1", ""]) {
      expect(isThisMachine(host), host).toBe(false)
      expect(isThisMachine(host, { exact: true }), host).toBe(false)
    }
  })

  test("a host as `URL` gives it:  lower case, IPv6 in brackets", () => {
    expect(isThisMachine(new URL("http://LOCALHOST:4747/x").hostname)).toBe(true)
    expect(isThisMachine(new URL("http://[::1]:4747/x").hostname, { exact: true })).toBe(true)
  })
})
