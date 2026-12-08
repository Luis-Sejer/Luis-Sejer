// Contribution heatmap with a log-scaled colour spectrum, so a 485-commit day
// doesn't wash out the 14s and 89s like GitHub's quartile greens do.
// No dependencies: Node 20+ fetch. Usage: GITHUB_TOKEN=... node isocalendar.mjs out.svg
import { writeFileSync } from "node:fs"

const token = process.env.GITHUB_TOKEN
const out = process.argv[2] ?? "isocalendar.svg"
const query = `{viewer{contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount}}}}}}`
const res = await fetch("https://api.github.com/graphql", {
  method: "POST",
  headers: { authorization: `bearer ${token}`, "user-agent": "isocalendar" },
  body: JSON.stringify({ query }),
})
const json = await res.json()
if (!json.data) throw new Error(JSON.stringify(json))
const { totalContributions: total, weeks } = json.data.viewer.contributionsCollection.contributionCalendar
const days = weeks.flatMap((w) => w.contributionDays)
const counts = days.map((d) => d.contributionCount)
const max = Math.max(...counts, 1)

let best = 0, run = 0
for (const c of counts) best = Math.max(best, (run = c ? run + 1 : 0))
// Today counts toward the streak only once it has contributions.
let current = 0
for (let i = counts.length - 1; i >= 0; i--) {
  if (counts[i]) current++
  else if (i !== counts.length - 1) break
}

// Soft light blue -> green -> yellow -> orange -> hot red, interpolated in log space.
const stops = ["#8ecae6", "#90be6d", "#f9c74f", "#f8961e", "#f94144"].map((h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16)))
const t = (c) => Math.log(c) / Math.log(max) // 1 -> 0, max -> 1
const color = (x) => {
  const p = Math.min(Math.max(x, 0), 1) * (stops.length - 1), i = Math.min(Math.floor(p), stops.length - 2), f = p - i
  return "#" + stops[i].map((a, k) => Math.round(a + (stops[i + 1][k] - a) * f).toString(16).padStart(2, "0")).join("")
}

const S = 11, G = 3, X0 = 32, Y0 = 78 // cell, gap, grid origin
const step = S + G
const width = X0 + weeks.length * step + 8
let cells = "", months = ""
weeks.forEach((week, w) => {
  const first = new Date(week.contributionDays[0].date)
  if (first.getUTCDate() <= 7 && w < weeks.length - 2)
    months += `<text x="${X0 + w * step}" y="${Y0 - 8}">${first.toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>`
  for (const { date, contributionCount: c } of week.contributionDays) {
    const d = new Date(date).getUTCDay()
    const fill = c ? `fill="${color(t(c))}"` : `class="e"`
    cells += `<rect x="${X0 + w * step}" y="${Y0 + d * step}" width="${S}" height="${S}" rx="2.5" ${fill}><title>${c} on ${date}</title></rect>`
  }
})
const dayLabels = [[1, "Mon"], [3, "Wed"], [5, "Fri"]].map(([d, l]) => `<text x="0" y="${Y0 + d * step + 9}">${l}</text>`).join("")

// Legend: the spectrum with ticks at round numbers on the same log scale.
const LY = Y0 + 7 * step + 18, LW = Math.min(300, width - X0 - 8)
const grad = stops.map((_, i) => `<stop offset="${i / (stops.length - 1)}" stop-color="${color(i / (stops.length - 1))}"/>`).join("")
const ticks = [1, 10, 100, 1000].filter((v) => v < max * 0.8).concat(max)
  .map((v) => { const x = X0 + t(v) * LW; return `<line x1="${x}" x2="${x}" y1="${LY + 10}" y2="${LY + 13}" class="k"/><text x="${x}" y="${LY + 25}" text-anchor="middle">${v.toLocaleString("en")}</text>` }).join("")
const legend = `<rect x="${X0}" y="${LY}" width="${LW}" height="10" rx="2.5" fill="url(#g)"/>${ticks}
<text x="${X0 + LW + 10}" y="${LY + 9}">contributions a day, log scale</text>`

const fmt = (n) => n.toLocaleString("en")
const stats = [
  [fmt(total), "contributions this year"],
  [fmt(max), "busiest day"],
  [`~${(total / days.length).toFixed(1)}`, "per day"],
  [`${best} days`, "best streak"],
  [`${current} ${current === 1 ? "day" : "days"}`, "current streak"],
]
const col = (width - X0) / stats.length
const statsSvg = stats.map(([v, l], i) => `<text x="${X0 + i * col}" y="18"><tspan class="v">${v}</tspan><tspan x="${X0 + i * col}" dy="16">${l}</tspan></text>`).join("")
const height = LY + 32

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<defs><linearGradient id="g">${grad}</linearGradient></defs>
<style>text{font:10px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#8b949e}.v{font-size:15px;font-weight:600;fill:#f8961e}.e{fill:#8b949e;fill-opacity:.15}.k{stroke:#8b949e}</style>
${statsSvg}${months}${dayLabels}<g>${cells}</g>${legend}
</svg>
`
writeFileSync(out, svg)
console.log(`wrote ${out}: ${days.length} days, max ${max}, ${width}x${height}`)
