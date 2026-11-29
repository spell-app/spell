import { createSignal, For, type Accessor, type Setter } from "solid-js"
import { render } from "@solidjs/web"

/****************
 * ### `<ListBenchSolid>`
 * The list benchmark's plain Solid half (epic `solid-2-final` P39, TLDR 75):  the same list as the Spell half
 * (`@spell/test/list-bench`), as plain Solid components.
 * - Its three buttons do what the Spell program's do:  make 1,000 rows, change every 10th row's label, clear.
 * - Each row is a component of its own, its label a signal, as each Spell row is a view with a label.
 * - `spell perf run --steps bench` presses each button and times it until the page has drawn it (`BenchMeasure`).
 * - Plain DOM, no Spell UI:  what "plain Solid components" costs, beside Spell's views drawn with Spell UI.
 ****************/

/** A row:  its label, a signal of its own. */
type BenchRow = { label: Accessor<string>; setLabel: Setter<string> }

/** How many rows a press of "Make" adds. */
const ROW_COUNT = 1000

/** A new row, labelled `label`. */
function rowOf(label: string): BenchRow {
  const [read, write] = createSignal(label)
  return { label: read, setLabel: write }
}

/** One row:  its label. */
function Row(props: { row: BenchRow }) {
  return <div class="bench-row">{props.row.label()}</div>
}

/** The buttons, then the rows. */
function ListBenchSolid() {
  const [rows, setRows] = createSignal<BenchRow[]>([])
  const make = () => setRows((now) => [...now, ...Array.from({ length: ROW_COUNT }, (_, at) => rowOf(`row ${at + 1}`))])
  const changeEveryTenth = () => {
    rows().forEach((row, at) => {
      if ((at + 1) % 10 === 0) row.setLabel(`${row.label()} !!!`)
    })
  }
  return (
    <div>
      <button class="bench-make" onClick={make}>
        Make 1,000 rows
      </button>
      <button class="bench-change" onClick={changeEveryTenth}>
        Change every 10th row
      </button>
      <button class="bench-clear" onClick={() => setRows([])}>
        Clear
      </button>
      <div class="bench-rows">
        <For each={rows()}>{(row) => <Row row={row} />}</For>
      </div>
    </div>
  )
}

render(() => <ListBenchSolid />, document.getElementById("bench")!)
