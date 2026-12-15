/**
 * A bar chart drawn with d3, for `<ui-chart engine="d3" draw="/components/ui/examples/d3-bars.js">`:
 * the d3 example of the chart's Spell UI pages, and of its tests.
 * - The chart's description names the columns:  `{ "x": "fruit", "y": "sold" }`.
 * - It's handed d3, the rows, the size, the colours and an empty `<svg>` that size;  it draws in the `<svg>` and
 *   returns it.
 * - Each bar carries `data-row`, its row's number, and `data-mark`:  so pointing at it shows its tip, and the arrow
 *   keys step from bar to bar.
 * - Colours as handed, untouched:  the chart swaps each for the page's theme.
 */
export default function draw({ d3, svg, rows, width, height, colors, spec }) {
  const x = spec.x ?? "x"
  const y = spec.y ?? "y"
  const margin = { top: 24, right: 16, bottom: 40, left: 40 }

  const across = d3
    .scaleBand(
      rows.map((row) => row[x]),
      [margin.left, width - margin.right]
    )
    .padding(0.2)
  const up = d3
    .scaleLinear([0, d3.max(rows, (row) => row[y]) ?? 0], [height - margin.bottom, margin.top])
    .nice(5)

  const chart = d3.select(svg).attr("font-size", 10)

  // grid lines across, behind the bars
  chart
    .append("g")
    .attr("stroke", colors.grid)
    .selectAll("line")
    .data(up.ticks(5))
    .join("line")
    .attr("x1", margin.left)
    .attr("x2", width - margin.right)
    .attr("y1", (tick) => up(tick))
    .attr("y2", (tick) => up(tick))

  // the axes, in the ink's colour (d3 draws them in `currentColor`)
  chart
    .append("g")
    .attr("color", colors.ink)
    .attr("transform", `translate(0, ${height - margin.bottom})`)
    .call(d3.axisBottom(across).tickSizeOuter(0))
    .attr("font-family", null)
  chart
    .append("g")
    .attr("color", colors.ink)
    .attr("transform", `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(up).ticks(5))
    .call((axis) => axis.select(".domain").remove())
    .attr("font-family", null)

  // the axes' names:  the column up above its axis, the column across under its middle
  chart
    .append("text")
    .attr("fill", colors.ink)
    .attr("x", margin.left)
    .attr("y", margin.top - 12)
    .attr("text-anchor", "end")
    .text(y)
  chart
    .append("text")
    .attr("fill", colors.ink)
    .attr("x", (margin.left + width - margin.right) / 2)
    .attr("y", height - 6)
    .attr("text-anchor", "middle")
    .text(x)

  // the bars, each marked with its row
  chart
    .append("g")
    .selectAll("rect")
    .data(rows)
    .join("rect")
    .attr("x", (row) => across(row[x]))
    .attr("y", (row) => up(row[y]))
    .attr("width", across.bandwidth())
    .attr("height", (row) => up(0) - up(row[y]))
    .attr("fill", colors.series[0])
    .attr("data-row", (_row, index) => index)
    .attr("data-mark", 0)

  return svg
}
