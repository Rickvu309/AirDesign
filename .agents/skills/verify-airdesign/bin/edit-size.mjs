import path from "node:path"
import { fileURLToPath } from "node:url"
import { play } from "./edit-pairings.mjs"
import { scenarios } from "./edit-scenarios.mjs"
import { loadTrees } from "./edit-trees.mjs"

export const sizes = [1_000, 4_950]
export const growth = { factor: 2, writes: 200, bytes: 20_000 }

const pure = (code) => ({ kind: "pair", a: code, after: code, b: code, s: code, control: false })

export const totals = (landings) => ({
  edits: landings.length,
  writes: landings.reduce((sum, each) => sum + each.writes, 0),
  rows: landings.reduce((sum, each) => sum + each.rows, 0),
  bytes: landings.reduce((sum, each) => sum + each.bytes, 0),
  ms: Math.round(landings.reduce((sum, each) => sum + each.ms, 0)),
  largest: Math.max(0, ...landings.map((each) => each.request ?? each.bytes)),
  refused: landings.filter((each) => !each.ok).length,
})

const grew = (head, main, key) => head[key] > main[key] * growth.factor && head[key] - main[key] > growth[key]

const kb = (bytes) => `${(bytes / 1000).toFixed(1)} KB`

export function editFaults(mainLandings, headLandings) {
  const byOnce = new Map(mainLandings.map((each) => [each.once, each]))
  const faults = []
  for (const edit of headLandings) {
    const main = byOnce.get(edit.once)
    if (main === undefined) continue
    if (["writes", "bytes"].some((key) => grew(edit, main, key)))
      faults.push(
        `edit ${edit.once} grew over main: ${String(main.writes)} writes ${kb(main.bytes)} to ${String(edit.writes)} writes ${kb(edit.bytes)} (${(edit.writes / Math.max(1, main.writes)).toFixed(1)}x writes, ${(edit.bytes / Math.max(1, main.bytes)).toFixed(1)}x bytes)`,
      )
  }
  return faults
}

export function sizeFaults({ main, head, limit }) {
  const faults = []
  if (head.largest > limit)
    faults.push(
      `a request of ${head.largest.toLocaleString("en-US")} bytes passes the server's limit of ${limit.toLocaleString("en-US")}`,
    )
  for (const key of ["writes", "bytes"])
    if (grew(head, main, key))
      faults.push(
        `${key} grew ${(head[key] / Math.max(1, main[key])).toFixed(1)}x over main (${main[key].toLocaleString("en-US")} to ${head[key].toLocaleString("en-US")}), more than ${String(growth.factor)}x`,
      )
  return faults
}

const shown = (edit) =>
  edit === undefined ? undefined : { writes: edit.writes, bytes: edit.bytes, ms: Math.round(edit.ms) }

export const perEdit = (main, head) =>
  [...new Set([...main, ...head].map((edit) => edit.once))].map((once) => ({
    once,
    main: shown(main.find((edit) => edit.once === once)),
    head: shown(head.find((edit) => edit.once === once)),
  }))

export async function runSize(trees, chosen, layersList = sizes) {
  const rows = []
  const limit = trees.head.doom.limits.body
  for (const layers of layersList)
    for (const scenario of chosen) {
      const ran = {}
      for (const code of ["main", "head"]) {
        try {
          const done = await play(trees, scenario, pure(code), layers)
          ran[code] = { landings: done.end.landings, log: done.log }
        } catch (error) {
          ran[code] = {
            threw: String(error?.message ?? error)
              .split("\n")[0]
              .slice(0, 200),
            landings: [],
            log: [],
          }
        }
      }
      const main = totals(ran.main.landings)
      const head = totals(ran.head.landings)
      const faults = [
        ...(ran.head.threw === undefined ? [] : [`threw on head: ${ran.head.threw}`]),
        ...sizeFaults({ main, head, limit }),
        ...editFaults(ran.main.landings, ran.head.landings),
      ]
      rows.push({
        scenario: scenario.name,
        layers,
        main,
        head,
        faults,
        edits: perEdit(ran.main.landings, ran.head.landings),
        log: ran.head.log,
      })
    }
  return rows
}

const flag = (args, name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined)

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2)
  const loading = loadTrees({ main: flag(args, "--main"), head: flag(args, "--head") })
  const trees = { main: { ...(await loading.main), label: "main" }, head: { ...(await loading.head), label: "head" } }
  const name = flag(args, "--scenario")
  const chosen = name === undefined ? scenarios : scenarios.filter((scenario) => scenario.name === name)
  if (chosen.length === 0) {
    process.stdout.write(
      `${JSON.stringify({ error: `no scenario ${name}; the scenarios are ${scenarios.map((each) => each.name).join(", ")}` })}\n`,
    )
    process.exit(2)
  }
  const layers = flag(args, "--layers")
  const started = Date.now()
  const rows = await runSize(trees, chosen, layers === undefined ? sizes : layers.split(",").map(Number))
  process.stdout.write(`${JSON.stringify({ rows, growth, seconds: (Date.now() - started) / 1000 })}\n`)
  process.exit(0)
}
