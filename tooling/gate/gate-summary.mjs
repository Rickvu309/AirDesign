import { journeyFolder, journeyNameOf } from "../../tests/journeys/journey-shards.mjs"
import { plainLog } from "../shared/failed-tests.mjs"
import { browserSpec } from "../test-selection/browser-change-map.mjs"

const bareWord = /^[A-Za-z0-9_./:@%+=,-]+$/
const failHeader = /^ FAIL\s/
const playwrightHeader = /^\s*\d+\) \S+\.spec\.\w+:\d+:\d+ › /
const typeError = /^\S+\(\d+,\d+\): error TS\d+:/
const thrown = /^(?:AssertionError|Error|TypeError|SyntaxError):/

const worthKeeping = (line) =>
  failHeader.test(line) ||
  playwrightHeader.test(line) ||
  typeError.test(line) ||
  line.startsWith("::error ") ||
  thrown.test(line)

const trimmed = (lines) => {
  let start = 0
  let end = lines.length
  while (start < end && lines[start].trim() === "") start += 1
  while (end > start && lines[end - 1].trim() === "") end -= 1
  return lines.slice(start, end)
}

const stitch = (lines, indexes) => {
  const chosen = [...indexes].sort((a, b) => a - b)
  const out = []
  let previous = -1
  for (const index of chosen) {
    const gap = index - previous - 1
    if (gap > 0) out.push(`… ${gap} more ${gap === 1 ? "line" : "lines"}`)
    out.push(lines[index])
    previous = index
  }
  const after = lines.length - 1 - previous
  if (after > 0) out.push(`… ${after} more ${after === 1 ? "line" : "lines"}`)
  return out
}

export const cappedLines = (text, limit = 40) => {
  const lines = trimmed(plainLog(text).split("\n"))
  if (lines.length <= limit) return lines
  const rank = []
  const take = (index) => {
    if (index >= 0 && index < lines.length && !rank.includes(index)) rank.push(index)
  }
  for (let index = 0; index < lines.length; index += 1) {
    const header = failHeader.test(lines[index]) || playwrightHeader.test(lines[index])
    if (!worthKeeping(lines[index])) continue
    const span = header ? 8 : 1
    for (let extra = 0; extra < span; extra += 1) take(index + extra)
  }
  if (rank.length < limit) {
    const head = Math.ceil((limit - rank.length) / 2)
    for (let index = 0; index < head; index += 1) take(index)
    for (let index = lines.length - 1; rank.length < limit && index >= 0; index -= 1) take(index)
  }
  return stitch(lines, rank.slice(0, limit))
}

export const shellWord = (word) => (bareWord.test(word) ? word : `'${String(word).replaceAll("'", "'\\''")}'`)

export const rerunCommand = (command, args = [], env) => {
  const prefix = Object.entries(env ?? {})
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => `${key}=${shellWord(value)}`)
    .join(" ")
  const body = [command, ...args].map((word) => shellWord(word)).join(" ")
  return prefix === "" ? body : `${prefix} ${body}`
}

const count = (amount, one, many) => `${amount} ${amount === 1 ? one : many}`

export const ciAlsoLine = ({ everything = false, because, parts = [], moreUnit = 0, skipped = [], blockProof }) => {
  const hints = skipped.filter((item) => item.includes("("))
  const bare = skipped.length - hints.length
  const bits = [
    ...(everything ? [`every part, because ${because}`] : []),
    ...(moreUnit > 0 ? [count(moreUnit, "more unit test file", "more unit test files")] : []),
    ...(parts.length > 0 ? [`${count(parts.length, "part", "parts")} (${parts.join(", ")})`] : []),
    ...(bare > 0 ? [count(bare, "check", "checks")] : []),
    ...hints,
    ...(blockProof === undefined ? [] : [blockProof]),
  ]
  return bits.length === 0 ? "CI will also run: nothing more" : `CI will also run: ${bits.join(", ")}`
}

const stateFolder = ".agents/skills/verify-airdesign/look/states/"

export const notRunLine = (changed) => {
  const edited = [
    [changed.filter(browserSpec).length, "browser spec", "browser specs"],
    [
      changed.filter((file) => file.startsWith(journeyFolder) && journeyNameOf(file.slice(journeyFolder.length)))
        .length,
      "journey",
      "journeys",
    ],
    [changed.filter((file) => file.startsWith(stateFolder)).length, "design state", "design states"],
  ].filter(([amount]) => amount > 0)
  if (edited.length === 0) return undefined
  return `The gate did not run the ${edited.map((each) => count(...each)).join(", ")} this diff edits. Run them here: pnpm prove --only browser-tests,journeys,look`
}

export const gateEnd = ({
  stamped = false,
  failed = [],
  seen = [],
  metricLine,
  loadLine,
  over,
  ciLine,
  notRun,
  tree = "",
}) => {
  const writes = []
  const write = (stream, text) => writes.push({ stream, text })
  const held = seen.filter((step) => step.held)
  const ordered = [
    ...failed.flatMap((name) => held.filter((step) => step.name === name)),
    ...held.filter((step) => !failed.includes(step.name)),
  ]
  for (const step of ordered) {
    const lines = cappedLines(step.output ?? "")
    if (lines.length > 0) write("error", `${lines.join("\n")}\n`)
    write("error", `fail ${step.name} ${step.seconds}s\n`)
  }
  for (const step of ordered) {
    if (step.hint) write("error", `${step.hint}\n`)
    write("error", `rerun ${step.name}: ${rerunCommand(step.command, step.args, step.env)}\n`)
  }
  write("out", `${metricLine}\n`)
  if (loadLine !== undefined) write("out", `${loadLine}\n`)
  if (over !== undefined) write("error", `${over}\n`)
  if (ciLine !== undefined) write("out", `${ciLine}\n`)
  if (notRun !== undefined) write("out", `${notRun}\n`)
  if (stamped) {
    write("out", "Run pnpm sweep to list cleanup candidates.\n")
    write("out", `gate passed ${tree.slice(0, 8)}: a commit with exactly these files may be pushed\n`)
  }
  if (failed.length > 0) write("error", `failed: ${failed.join(", ")}\n`)
  return writes
}
