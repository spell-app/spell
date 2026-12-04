import { describe, expect, it, vi } from "vite-plus/test"

import { expectAccessible } from "spell/test-helpers/A11y"
import { ElementFixture } from "spell/test-helpers/ElementFixture"
import { UITree, type TreeItemData } from "spell/ui/components/ui-tree"

/** `<ui-tree hide-root>`:  the top row draws no row;  the rows inside it are the top rows. */

/** The row labelled `label`. */
function row(host: Element, label: string): HTMLElement {
  return host.querySelector<HTMLElement>(`[label="${label}"]`)!
}

/** The labels of the rows on screen, in order. */
function onScreen(host: Element): string[] {
  return [...host.querySelectorAll<HTMLElement>("ui-tree-item")]
    .filter((item) => item.shadowRoot!.querySelector('[part~="row"]')?.checkVisibility())
    .map((item) => item.getAttribute("label")!)
}

/** The labels of the selected rows, in order. */
function selected(host: Element): string[] {
  return [...host.querySelectorAll("ui-tree-item[selected]")].map((item) => item.getAttribute("label")!)
}

/** The open rows, outermost first. */
function chain(host: Element): string[] {
  return [...host.querySelectorAll("ui-tree-item[open]")].map((item) => item.getAttribute("label")!)
}

/** A click on `label`'s row. */
async function click(host: Element, label: string) {
  const box = row(host, label).shadowRoot!.querySelector<HTMLElement>('[part~="label"]')!
  box.dispatchEvent(new MouseEvent("click", { bubbles: true, composed: true }))
  await ElementFixture.settle()
}

/** `key` pressed on what has the focus. */
async function press(key: string) {
  const target = document.activeElement as HTMLElement
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }))
  await ElementFixture.settle()
}

/** The path line's words. */
function pathWords(host: Element): string[] {
  return [...host.shadowRoot!.querySelectorAll('[part~="path-row"]')].map((each) => each.textContent!)
}

/** Where `label`'s row starts, from the tree's own left edge. */
function leftOf(host: Element, label: string): number {
  const line = row(host, label).shadowRoot!.querySelector('[part~="row"]')!
  return Math.round(line.getBoundingClientRect().left - host.getBoundingClientRect().left)
}

/** A system over its parts:  Alpha (Rack (Shelf (Blade)), Box), its top row hidden. */
async function system(attributes = "", roots = "") {
  const host = (await ElementFixture.render(
    `<ui-tree hide-root ${attributes} label="System" style="height: 200px; width: 900px">
      <ui-tree-item label="Alpha" open>
        <ui-tree-item label="Rack">
          <ui-tree-item label="Shelf">
            <ui-tree-item label="Blade"></ui-tree-item>
          </ui-tree-item>
        </ui-tree-item>
        <ui-tree-item label="Box"></ui-tree-item>
      </ui-tree-item>
      ${roots}
    </ui-tree>`
  )) as HTMLElement & { path?: string[] }
  await ElementFixture.settle()
  return host
}

describe("<ui-tree hide-root>", () => {
  it("draws no row for the top row:  the rows inside it are the top rows, a level less deep", async () => {
    const host = await system()
    expect(onScreen(host)).toEqual(["Rack", "Box"])
    const internals = (label: string) => (row(host, label) as unknown as { internals: ElementInternals }).internals
    expect(internals("Alpha").role).toBe("none")
    expect(internals("Alpha").ariaLevel).toBeNull()
    expect(internals("Rack").role).toBe("treeitem")
    expect(internals("Rack").ariaLevel).toBe("1")
    const rowOf = (label: string) => row(host, label).shadowRoot!.querySelector<HTMLElement>('[part~="row"]')!
    expect(parseFloat(getComputedStyle(rowOf("Rack")).paddingInlineStart)).toBeLessThan(12)
  })

  it("keys walk the shown rows:  left on a top row goes nowhere, right opens then goes in", async () => {
    const host = await system()
    row(host, "Rack").focus()
    await press("ArrowLeft")
    expect(document.activeElement).toBe(row(host, "Rack"))
    await press("ArrowDown")
    expect(document.activeElement).toBe(row(host, "Box"))
    await press("Home")
    await press("ArrowRight")
    expect(onScreen(host)).toEqual(["Rack", "Shelf", "Box"])
    await press("ArrowRight")
    expect(document.activeElement).toBe(row(host, "Shelf"))
    await press("ArrowLeft")
    await press("ArrowLeft")
    expect(document.activeElement).toBe(row(host, "Rack"))
  })

  it("closeAll() keeps the hidden row's rows showing", async () => {
    const host = await system()
    ;(host as unknown as { closeAll(): void }).closeAll()
    await ElementFixture.settle()
    expect(onScreen(host)).toEqual(["Rack", "Box"])
  })

  it("with several top rows, shows each one's rows in turn", async () => {
    const host = await system(
      "",
      `<ui-tree-item label="Beta"><ui-tree-item label="Desk"></ui-tree-item></ui-tree-item>`
    )
    expect(onScreen(host)).toEqual(["Rack", "Box", "Desk"])
  })
})

describe('<ui-tree hide-root appearance="columns">', () => {
  it("the top row's rows are the first column, under the first title", async () => {
    const host = await system('appearance="columns" column-titles="Top, Middle, Bottom"')
    expect(onScreen(host)).toEqual(["Rack", "Box"])
    const titles = [...host.shadowRoot!.querySelectorAll(".column-title")].map((title) => title.textContent)
    expect(titles).toEqual(["Top"])
    expect(host.shadowRoot!.querySelectorAll(".column-edge").length).toBe(1)
    await click(host, "Rack")
    expect(onScreen(host)).toEqual(["Rack", "Shelf", "Box"])
    expect(leftOf(host, "Shelf") - leftOf(host, "Rack")).toBeGreaterThan(100)
    expect(row(host, "Shelf").getBoundingClientRect().top).toBe(row(host, "Rack").getBoundingClientRect().top)
    const deeper = row(host, "Rack").shadowRoot!.querySelector(".rows > .column-title")!
    expect(deeper.textContent).toBe("Middle")
  })

  it("picks and `path` start at the shown rows:  the hidden row is never a step", async () => {
    const host = await system('appearance="columns" sticky-path')
    const changed = vi.fn()
    host.addEventListener("ui-changed", (event) => changed((event as CustomEvent).detail))
    await click(host, "Rack")
    await click(host, "Shelf")
    expect(host.path).toEqual(["Rack", "Shelf"])
    expect(selected(host)).toEqual(["Shelf"])
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ path: ["Rack", "Shelf"] }))
    expect(pathWords(host)).toEqual(["Rack", "Shelf"])
    await click(host, "Box")
    expect(host.path).toEqual(["Box"])
    expect(chain(host)).toEqual(["Alpha", "Box"])
  })

  it("a page's `open` and `selected` on a deep row show it, and a page's `path` opens it", async () => {
    const host = await system('appearance="columns"')
    host.path = ["Rack", "Shelf", "Blade"]
    await ElementFixture.settle()
    expect(selected(host)).toEqual(["Blade"])
    expect(onScreen(host)).toEqual(["Rack", "Shelf", "Blade", "Box"])

    const marked = (await ElementFixture.render(
      `<ui-tree hide-root appearance="columns" label="System" style="height: 200px; width: 900px">
        <ui-tree-item label="Alpha" open>
          <ui-tree-item label="Rack" open>
            <ui-tree-item label="Shelf" selected></ui-tree-item>
          </ui-tree-item>
        </ui-tree-item>
      </ui-tree>`
    )) as HTMLElement & { path?: string[] }
    await ElementFixture.settle()
    expect(onScreen(marked)).toEqual(["Rack", "Shelf"])
    expect(selected(marked)).toEqual(["Shelf"])
  })

  it("keys select as they move:  left from the first column goes nowhere", async () => {
    const host = await system('appearance="columns"')
    row(host, "Rack").focus()
    await press("ArrowDown")
    expect(selected(host)).toEqual(["Box"])
    await press("ArrowUp")
    expect(selected(host)).toEqual(["Rack"])
    await press("ArrowLeft")
    expect(selected(host)).toEqual(["Rack"])
    expect(document.activeElement).toBe(row(host, "Rack"))
    await press("ArrowRight")
    expect(document.activeElement).toBe(row(host, "Shelf"))
    expect(host.path).toEqual(["Rack", "Shelf"])
    await press("ArrowLeft")
    expect(document.activeElement).toBe(row(host, "Rack"))
  })

  it("`filter` filters the shown first column", async () => {
    const host = await system('appearance="columns"')
    host.setAttribute("filter", "box")
    await ElementFixture.settle()
    expect(onScreen(host)).toEqual(["Box"])
    host.removeAttribute("filter")
    await ElementFixture.settle()
    expect(onScreen(host)).toEqual(["Rack", "Box"])
  })

  it("is accessible", async () => {
    const host = await system('appearance="columns"')
    await click(host, "Rack")
    await expectAccessible(host)
  })
})

describe('<ui-tree hide-root appearance="columns"> from `items`', () => {
  type TreeHost = HTMLElement & { items?: TreeItemData[]; path?: string[] }

  /** Alpha (Rack (Shelf), Box), and with `isMany`, Beta (Desk). */
  function parts(isMany = false): TreeItemData[] {
    const alpha: TreeItemData = {
      id: "alpha",
      label: "Alpha",
      children: [
        { id: "rack", label: "Rack", children: () => [{ id: "shelf", label: "Shelf" }] },
        { id: "box", label: "Box" }
      ]
    }
    const beta: TreeItemData = {
      id: "beta",
      label: "Beta",
      children: () => Promise.resolve([{ id: "desk", label: "Desk" }])
    }
    return isMany ? [alpha, beta] : [alpha]
  }

  async function dataTree(isMany = false): Promise<TreeHost> {
    const host = (await ElementFixture.render(
      `<ui-tree hide-root appearance="columns" label="System" style="height: 200px; width: 900px"></ui-tree>`
    )) as TreeHost
    host.items = parts(isMany)
    await ElementFixture.settle()
    await new Promise((done) => setTimeout(done, 0))
    await ElementFixture.settle()
    return host
  }

  function columnLabels(host: Element): string[][] {
    return [...host.shadowRoot!.querySelectorAll("ul.column")].map((column) =>
      [...column.querySelectorAll(".column-row .words")].map((words) => words.textContent!)
    )
  }

  it("draws the top item's children as the first column;  a pick's path starts there", async () => {
    const host = await dataTree()
    expect(columnLabels(host)).toEqual([["Rack", "Box"]])
    host.shadowRoot!.querySelector<HTMLElement>('.column-row[data-id="rack"]')!.click()
    await ElementFixture.settle()
    expect(columnLabels(host)).toEqual([["Rack", "Box"], ["Shelf"]])
    expect(host.path).toEqual(["rack"])
  })

  it("with several top items, each one's children in turn, promised ones waited for", async () => {
    const host = await dataTree(true)
    expect(columnLabels(host)).toEqual([["Rack", "Box", "Desk"]])
  })

  it("is a boolean attribute of the tree", () => {
    const attribute = UITree.describe().attributes?.find((each) => each.name === "hide-root")
    expect(attribute?.kind).toBe("keyOnly")
  })
})
