const defaultPart = "source"

export const partsOf = ({ part = defaultPart }) => (Array.isArray(part) ? part : [part])

export const validate = (rows) => {
  const names = new Set()
  const gateOrders = { cheap: new Set(), affected: new Set() }
  let rerun
  for (const row of rows) {
    const refuse = (fix) => {
      throw new Error(`${row.name}: ${fix}.`)
    }
    const { name, kind, command, where = "everywhere", verdict, after, lane, gate, preflight } = row
    if (typeof name !== "string" || !/^[a-z][a-z0-9-]*$/.test(name)) refuse("give the step a lowercase name")
    if (names.has(name)) refuse("give each step a unique name")
    names.add(name)
    if (!["rule", "tests", "build", "report"].includes(kind)) refuse("set kind to rule, tests, build, or report")
    if (typeof command !== "string" || !command.trim()) refuse("set command to an executable")
    const parts = partsOf(row)
    if (
      parts.length === 0 ||
      new Set(parts).size !== parts.length ||
      parts.some((part) => typeof part !== "string" || !/^[a-z][a-z0-9-]*$/.test(part)) ||
      (parts.includes("all") && row.part !== "all")
    )
      refuse("name one or more distinct parts, or use all")
    if (!["everywhere", "ci"].includes(where)) refuse("set where to everywhere or ci")
    if (kind === "report" && verdict !== undefined) refuse("remove verdict from the report")
    if (verdict !== undefined && !["block", "warn", "warn-after-pr"].includes(verdict))
      refuse("set verdict to block, warn, or warn-after-pr")
    if (after !== undefined && after !== "work") refuse("set after to work or omit it")
    if (preflight && (lane !== undefined || after !== undefined))
      refuse("remove preflight or run outside the lane and stage barrier")
    if (preflight && gate?.select !== undefined) refuse("remove preflight or select this step in the cheap gate")
    if (gate !== undefined) {
      if (where === "ci") refuse("remove gate or allow this step locally")
      if (!Number.isInteger(gate?.order) || gate.order < 1) refuse("give gate a positive integer order")
      if (gate.select !== undefined && typeof gate.select !== "function") refuse("make gate.select a function")
      const orders = gate.select === undefined ? gateOrders.cheap : gateOrders.affected
      if (orders.has(gate.order)) refuse("give each gate step in this phase a unique order")
      orders.add(gate.order)
    }
    if (row.rerunAlone) {
      if (kind !== "tests" || !row.judgedOnCi || gate?.select === undefined)
        refuse("give a rerun a gate selector on a test judged on ci")
      if (rerun !== undefined) refuse("give only one gate step a rerun")
      rerun = row
    }
    if (row.stampOnFailure && !row.judgedOnCi) refuse("set judgedOnCi to allow a stamp after failure")
    if (row.beforePush !== undefined && (typeof row.beforePush !== "function" || gate !== undefined || where === "ci"))
      refuse("make beforePush a function on a step the gate leaves out and that runs locally")
    if (row.narrow !== undefined && (typeof row.narrow !== "function" || preflight || lane !== undefined))
      refuse("make narrow a function on a step outside the preflight and the lanes")
  }
  return rerun
}
