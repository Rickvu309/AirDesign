import path from "node:path"

export class RegenError extends Error {}

export const commandText = (command) => command.join(" ")

export const validateTable = (table) => {
  const names = new Set()
  for (const generator of table) {
    const refuse = (fix) => {
      throw new RegenError(`generator ${generator.name}: ${fix}`)
    }
    if (typeof generator.name !== "string" || !/^[a-z][a-z0-9-]*$/.test(generator.name))
      refuse("give it a lowercase name")
    if (names.has(generator.name)) refuse("give each generator a unique name")
    names.add(generator.name)
    if (!Array.isArray(generator.writes) || generator.writes.length === 0) refuse("name the files it writes")
    if (!Array.isArray(generator.inputs) || generator.inputs.length === 0) refuse("name the inputs it reads")
    if (!Array.isArray(generator.command) || generator.command.length === 0) refuse("give its command as an array")
    if (typeof generator.stale !== "function") refuse("give it a stale function")
    if (typeof generator.safe !== "boolean") refuse("say whether it is safe without a decision")
    if (!generator.safe && typeof generator.reason !== "string") refuse("say why it needs a decision")
    if (generator.safe && typeof generator.fix !== "function") refuse("give a safe generator a fix function")
    if ((generator.whole ?? []).some((file) => !generator.writes.includes(file)))
      refuse("list in whole only files it writes")
  }
  for (const generator of table)
    for (const need of generator.needs ?? [])
      if (!names.has(need)) throw new RegenError(`generator ${generator.name} needs ${need}, which is not declared`)
}

export const orderGenerators = (table) => {
  validateTable(table)
  const byName = new Map(table.map((generator) => [generator.name, generator]))
  const ordered = []
  const state = new Map()
  const visit = (generator, trail) => {
    if (state.get(generator.name) === "done") return
    if (state.get(generator.name) === "open")
      throw new RegenError(`generators need each other in a circle: ${[...trail, generator.name].join(" -> ")}`)
    state.set(generator.name, "open")
    for (const need of generator.needs ?? []) visit(byName.get(need), [...trail, generator.name])
    state.set(generator.name, "done")
    ordered.push(generator)
  }
  for (const generator of table) visit(generator, [])
  return ordered
}

const touches = (generator, files) =>
  files.some((file) => [...generator.inputs, ...generator.writes].some((glob) => path.posix.matchesGlob(file, glob)))

export const selectGenerators = (table, { all = false, only, changed = [] }) => {
  const ordered = orderGenerators(table)
  if (only !== undefined) {
    const found = ordered.filter((generator) => generator.name === only)
    if (found.length === 0)
      throw new RegenError(
        `no generator named ${only}. Names: ${ordered.map((generator) => generator.name).join(", ")}`,
      )
    return { selected: found, skipped: [] }
  }
  if (all) return { selected: ordered, skipped: [] }
  const selected = ordered.filter((generator) => !generator.safe || touches(generator, changed))
  return { selected, skipped: ordered.filter((generator) => !selected.includes(generator)) }
}

const entry = (generator, item, status) => ({
  generator: generator.name,
  status,
  file: item.file,
  why: item.why,
  command: item.command === null ? null : commandText(item.command ?? generator.command),
  ...(generator.safe
    ? item.decision === undefined
      ? {}
      : { decision: item.decision }
    : { decision: generator.reason }),
})

const isDecision = (generator, item) => !generator.safe || item.decision !== undefined

export const checkGenerators = async (selected, ctx) => {
  const found = await Promise.all(selected.map(async (generator) => generator.stale(ctx)))
  return selected.flatMap((generator, index) =>
    found[index].map((item) => entry(generator, item, isDecision(generator, item) ? "decision" : "stale")),
  )
}

export const fixGenerators = async (selected, ctx) => {
  const entries = []
  for (const generator of selected) {
    const before = await generator.stale(ctx)
    const open = []
    const settled = []
    for (const item of before) {
      if (isDecision(generator, item)) open.push(entry(generator, item, "decision"))
      else settled.push(item)
    }
    entries.push(...open)
    if (settled.length === 0) continue
    try {
      await generator.fix(ctx)
    } catch (error) {
      for (const item of settled) entries.push({ ...entry(generator, item, "failed"), why: error.message })
      continue
    }
    const after = (await generator.stale(ctx)).filter((item) => !isDecision(generator, item))
    for (const item of settled) {
      const still = after.find((left) => left.file === item.file)
      entries.push(
        still === undefined
          ? entry(generator, item, "fixed")
          : { ...entry(generator, item, "failed"), why: `still stale after its command: ${still.why}` },
      )
    }
  }
  return entries
}

export const summary = ({ entries, selected, skipped }) => {
  const count = (status) => entries.filter((each) => each.status === status).length
  return {
    fixed: count("fixed"),
    stale: count("stale"),
    decision: count("decision"),
    failed: count("failed"),
    fresh: selected.length - new Set(entries.map((each) => each.generator)).size,
    skipped: skipped.length,
  }
}

export const exitCode = ({ stale, decision, failed }) => (stale + decision + failed > 0 ? 1 : 0)

const verbs = {
  fixed: "fixed",
  stale: "stale",
  decision: "decision",
  failed: "failed",
}

export const reportText = ({ entries, counts, mode, skipped = [] }) => {
  const lines = entries.map((each) => {
    const head = `${verbs[each.status].padEnd(8)} ${each.file}  ${each.why}`
    if (each.status === "fixed") return `${head}  (${each.command})`
    if (each.status === "decision")
      return `${head}\n         needs a decision${each.decision === undefined ? "" : `: ${each.decision}`}${each.command === null ? "" : `\n         then: ${each.command}`}`
    return `${head}\n         fix: ${each.command}`
  })
  const parts = [
    counts.fixed > 0 ? `${counts.fixed} fixed` : undefined,
    counts.stale > 0 ? `${counts.stale} stale` : undefined,
    counts.decision > 0 ? `${counts.decision} need a decision` : undefined,
    counts.failed > 0 ? `${counts.failed} failed` : undefined,
    `${counts.fresh} fresh`,
    counts.skipped > 0 ? `${counts.skipped} skipped` : undefined,
  ].filter(Boolean)
  const left = skipped.map((each) => `${"skipped".padEnd(8)} ${each.generator}  ${each.why}`)
  return [...lines, ...left, `regen ${mode}: ${parts.join(", ")}`].join("\n")
}
