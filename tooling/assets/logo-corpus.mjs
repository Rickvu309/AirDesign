import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

await import("../../apps/api/src/source-hooks.ts")
const { brandQuery } = await import("../../packages/catalog/src/logo-wire.ts")
const { findLogos, logoFinder } = await import("../../apps/api/src/doom/brand-logo.ts")
const { nodeNet } = await import("../../apps/api/src/platform/image-fetch.ts")
const { pageNet } = await import("../../apps/api/src/platform/site-icons.ts")

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const corpus = JSON.parse(fs.readFileSync(path.join(root, "apps/api/src/platform/logo-corpus.json"), "utf8")).domains
const runs = Number(process.env.LOGO_CORPUS_RUNS ?? 3)
const out = process.argv[2]

function memoryDb() {
  const finds = new Map()
  const files = new Map()
  return {
    query: async (sql, values) => {
      if (sql.includes("from deck.logo_find")) {
        const row = finds.get(values[0])
        return { rows: row === undefined ? [] : [row] }
      }
      if (sql.includes("from deck.logo_file")) {
        const row = files.get(values[0])
        return { rows: row === undefined ? [] : [row] }
      }
      if (sql.includes("into deck.logo_file")) {
        const [sha256, type, bytes, width, height, alpha] = values
        if (!files.has(sha256)) files.set(sha256, { type, bytes, width, height, alpha })
      }
      if (sql.includes("into deck.logo_find"))
        finds.set(values[0], { checked: values[1], found: JSON.parse(values[2]) })
      return { rows: [] }
    },
  }
}

function timedNet(net, step, spent) {
  return {
    resolve: net.resolve,
    get: async (...args) => {
      const start = performance.now()
      try {
        return await net.get(...args)
      } finally {
        spent[step] = (spent[step] ?? 0) + performance.now() - start
      }
    },
  }
}

const quantile = (values, q) => {
  const sorted = [...values].sort((a, b) => a - b)
  return sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)]
}
const summary = (values) => ({
  count: values.length,
  median: Math.round(quantile(values, 0.5)),
  p95: Math.round(quantile(values, 0.95)),
  spread: values.length === 0 ? 0 : Math.round(Math.max(...values) - Math.min(...values)),
})

const report = { runs: [], domains: {} }
for (let run = 1; run <= runs; run += 1) {
  const db = memoryDb()
  const spent = {}
  const finder = logoFinder({
    logoNet: timedNet(pageNet, "page", spent),
    imageNet: timedNet(nodeNet, "image", spent),
    logoDevKey: process.env.LOGO_DEV_SECRET_KEY,
  })
  const bundled = []
  const cold = []
  const cached = []
  const limiter = {}
  let upstream = 0
  for (const entry of corpus) {
    {
      const query = brandQuery(entry.domain)
      const before = { ...spent }
      const start = performance.now()
      const found = await findLogos(db, query, finder)
      const took = performance.now() - start
      const first = found.ok ? found.logos[0] : undefined
      const local = first === undefined || !["site", "logo.dev"].includes(first.from)
      const askedUpstream = !(first !== undefined && local)
      if (askedUpstream) {
        upstream += 1
        cold.push(took)
        const page = (spent.page ?? 0) - (before.page ?? 0)
        limiter[page >= took / 2 ? "page" : "icon"] = (limiter[page >= took / 2 ? "page" : "icon"] ?? 0) + 1
      } else bundled.push(took)
      const again = performance.now()
      await findLogos(db, query, finder)
      if (askedUpstream) cached.push(performance.now() - again)
      const seen = report.domains[entry.domain] ?? { group: entry.group, expect: entry.expect, answers: [] }
      seen.answers.push(
        first === undefined
          ? { miss: found.ok ? "none" : found.miss }
          : {
              from: first.from,
              name: first.name,
              kind: first.kind,
              width: first.width,
              height: first.height,
              type: first.type,
            },
      )
      report.domains[entry.domain] = seen
      if (out !== undefined && run === 1 && first !== undefined) {
        fs.mkdirSync(out, { recursive: true })
        const extension = first.type === "image/svg+xml" ? "svg" : first.type.split("/")[1]
        fs.writeFileSync(path.join(out, `${entry.group}-${entry.domain}-${first.from}.${extension}`), first.bytes)
      }
    }
  }
  report.runs.push({ run, bundled: summary(bundled), cold: summary(cold), cached: summary(cached), upstream, limiter })
}

const first = Object.entries(report.domains).map(([domain, seen]) => ({ domain, ...seen, answer: seen.answers[0] }))
const byGroup = {}
for (const each of first) {
  const group = (byGroup[each.group] ??= { found: 0, of: 0, fromBundle: 0 })
  group.of += 1
  if (each.answer.from !== undefined) group.found += 1
  if (each.answer.from !== undefined && !["site", "logo.dev"].includes(each.answer.from)) group.fromBundle += 1
}
console.log(JSON.stringify({ byGroup, runs: report.runs }, null, 1))
for (const each of first)
  console.log(
    each.group.padEnd(8),
    each.domain.padEnd(36),
    each.answer.from === undefined
      ? `miss ${each.answer.miss}`
      : `${each.answer.from} ${each.answer.kind} ${each.answer.name} ${Math.round(each.answer.width)}x${Math.round(each.answer.height)}`,
  )
