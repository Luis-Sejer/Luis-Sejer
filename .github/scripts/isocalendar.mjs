// Isometric contribution calendar with log-scaled heights, so a 485-commit day
// doesn't flatten everything else. No dependencies: Node 20+ fetch.
// Usage: GITHUB_TOKEN=... node isocalendar.mjs out.svg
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
const average = total / days.length

// Geometry: week axis U runs right, day axis V runs toward the viewer.
const U = [10, 3.4], V = [-6.5, 5.5], H = 34, X0 = 60, Y0 = 110
const level = (c) => (c ? Math.log1p(c) / Math.log1p(max) : 0)
const greens = ["#0e4429", "#006d32", "#26a641", "#39d353"]
const color = (c) => (c ? greens[Math.min(3, Math.floor(level(c) * 4))] : "#8b949e")
const shade = (hex, f) => "#" + hex.slice(1).match(/../g).map((h) => Math.round(parseInt(h, 16) * f).toString(16).padStart(2, "0")).join("")
const pt = ([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`

let tiles = "", labels = ""
weeks.forEach((week, w) => {
  const first = new Date(week.contributionDays[0].date)
  if (first.getUTCDate() <= 7 && w > 0)
    labels += `<text x="${(X0 + w * U[0] + 7 * V[0]).toFixed(1)}" y="${(Y0 + w * U[1] + 7 * V[1] + 16).toFixed(1)}">${first.toLocaleString("en", { month: "short", timeZone: "UTC" })}</text>`
  for (const day of week.contributionDays) {
    const d = new Date(day.date).getUTCDay(), c = day.contributionCount
    const h = c ? 2 + level(c) * H : 0
    const bx = X0 + w * U[0] + d * V[0], by = Y0 + w * U[1] + d * V[1]
    const top = [[bx, by - h], [bx + U[0], by + U[1] - h], [bx + U[0] + V[0], by + U[1] + V[1] - h], [bx + V[0], by + V[1] - h]]
    const fill = color(c), op = c ? "" : ` fill-opacity=".22"`
    tiles += `<g${op}><title>${c} on ${day.date}</title>`
    if (h) {
      const drop = ([x, y]) => [x, y + h]
      tiles += `<path fill="${shade(fill, 0.55)}" d="M${pt(top[3])} L${pt(top[2])} L${pt(drop(top[2]))} L${pt(drop(top[3]))}Z"/>`
      tiles += `<path fill="${shade(fill, 0.75)}" d="M${pt(top[1])} L${pt(top[2])} L${pt(drop(top[2]))} L${pt(drop(top[1]))}Z"/>`
    }
    tiles += `<path fill="${fill}" d="M${top.map(pt).join(" L")}Z"/></g>`
  }
})

const fmt = (n) => n.toLocaleString("en")
const stats = [
  [fmt(total), "contributions this year"],
  [fmt(max), "busiest day"],
  [`~${average.toFixed(1)}`, "per day"],
  [`${best} days`, "best streak"],
  [`${current} ${current === 1 ? "day" : "days"}`, "current streak"],
]
const width = X0 + weeks.length * U[0] + 20, height = Y0 + 7 * V[1] + weeks.length * U[1] + 50
const statY = 30
const statsSvg = stats.map(([v, l], i) => `<text x="${20 + i * ((width - 40) / stats.length)}" y="${statY}"><tspan class="v">${v}</tspan><tspan x="${20 + i * ((width - 40) / stats.length)}" dy="16">${l}</tspan></text>`).join("")

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
<style>text{font:11px -apple-system,BlinkMacSystemFont,"Segoe UI",Helvetica,Arial,sans-serif;fill:#8b949e}.v{font-size:15px;font-weight:600;fill:#39d353}</style>
<g>${labels}</g><g>${tiles}</g>${statsSvg}
</svg>
`
writeFileSync(out, svg)
console.log(`wrote ${out}: ${days.length} days, max ${max}, ${width}x${height}`)
