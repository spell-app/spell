import { describe, expect, test } from "vite-plus/test"

import { SRV } from "spell/server"

describe("formatCode()", () => {
  test("formats TypeScript as the toolchain does by default:  double quotes, no semicolons", async () => {
    expect(await SRV.formatCode("x.ts", "const a = 'x';\n")).toBe('const a = "x"\n')
  })

  test("takes an app's quotes, semicolons and width", async () => {
    const code = await SRV.formatCode("x.tsx", 'const a = "x"\nconst b = <p>{a}</p>\n', {
      singleQuote: true,
      semi: true
    })
    expect(code).toBe("const a = 'x';\nconst b = <p>{a}</p>;\n")
    const long = "const value = [1, 2, 3, 4, 5, 6, 7, 8, 9]\n"
    expect(await SRV.formatCode("y.ts", long, { printWidth: 20 })).toContain("\n  1,")
  })

  test("formatHTML() takes the same options and defaults to the toolchain's", async () => {
    expect(await SRV.formatHTML("x.html", "<p   class='a'>b</p>")).toBe('<p class="a">b</p>\n')
    const wide = `<p>${"word ".repeat(30)}</p>`
    expect((await SRV.formatHTML("x.html", wide, { printWidth: 40 })).split("\n").length).toBeGreaterThan(
      (await SRV.formatHTML("x.html", wide)).split("\n").length
    )
  })
})
