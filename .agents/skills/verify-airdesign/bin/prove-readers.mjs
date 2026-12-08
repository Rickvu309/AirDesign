const bundleLimit = 0.005

export const plain = (output) => output.replace(/\u001b\[[0-9;]*m/g, "")
export const lastJson = (output) => {
  const line = output.split("\n").findLast((each) => each.trim().startsWith("{"))
  return line === undefined ? undefined : JSON.parse(line)
}
export const tail = (output, lines = 3) =>
  plain(output)
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "" && !line.startsWith("at ") && !/ELIFECYCLE|ERR_PNPM/.test(line))
    .slice(-lines)
    .join(" | ")
    .slice(0, 400)
const percent = (ratio) => `${ratio >= 0 ? "+" : ""}${(ratio * 100).toFixed(2)}%`
const kb = (bytes) => `${(bytes / 1024).toFixed(1)} KB`

const findings = (output) =>
  plain(output)
    .split("\n")
    .filter((line) => /^\S+:\d+:\d+\s{2}\S/.test(line.trim()))
    .slice(0, 2)
    .join(" | ")

export const exitCode = ({ status, output }, passed, said) => {
  if (status !== 0) return { status: "FAIL", evidence: findings(output) || tail(output) || `exit ${String(status)}` }
  if (said !== undefined && !said.test(plain(output)))
    return { status: "NOT RUN", evidence: `exit 0 without its result line: ${tail(output, 1) || "no output"}` }
  return { status: "PASS", evidence: passed?.(output) ?? (tail(output, 1) || "exit 0") }
}

export const says = (pattern) => (ran) => exitCode(ran, undefined, pattern)

const vitestCount = (output) => {
  const tests = /Tests\s+(.+?)\s*(?:\(|$)/m.exec(plain(output))?.[1]
  return tests === undefined ? undefined : `tests ${tests.replace(/\s+/g, " ")}`
}

export const readVitest = (ran) => {
  const read = exitCode(ran, vitestCount, /Tests\s+.*\b[1-9]\d* passed/)
  if (read.status === "FAIL") {
    const failed = [...plain(ran.output).matchAll(/FAIL\s+(?:\|?[\w-]+\|?\s+)?(\S+\.test\.\w+)/g)].map(
      (match) => match[1],
    )
    return { ...read, evidence: failed.length > 0 ? `failed ${[...new Set(failed)].join(", ")}` : read.evidence }
  }
  return read
}

export const readSame = (ran) => {
  const output = plain(ran.output)
  const summary = /^\d+ drawings in \d+ units: .+$/m.exec(output)?.[0]
  if (summary === undefined) return { status: "FAIL", evidence: tail(ran.output) || "the check did not finish" }
  if (ran.status === 0) return { status: "PASS", evidence: summary }
  const units = [...new Set([...output.matchAll(/^(?:changed|new|gone|error|card)\s+(\S+)/gm)].map(([, unit]) => unit))]
  const more = units.length > 5 ? ` and ${String(units.length - 5)} more` : ""
  return {
    status: "FAIL",
    evidence: units.length === 0 ? summary : `${summary}: ${units.slice(0, 5).join(", ")}${more}`,
    ...(units.length > 0 ? { rerun: `pnpm skiair:show ${units[0]}` } : {}),
  }
}

export const readBundle = (ran) => {
  const size = lastJson(ran.output)
  if (ran.status !== 0 || size?.head === undefined)
    return { status: "FAIL", evidence: tail(ran.output) || "the size probe printed nothing" }
  const line = `${kb(size.base.bytes)} -> ${kb(size.head.bytes)} (${percent(size.growth)}, limit +0.50%; gzip ${kb(size.base.gzip)} -> ${kb(size.head.gzip)}${size.base.cached ? ", base cached" : ""})`
  return { status: size.growth <= bundleLimit ? "PASS" : "FAIL", evidence: line }
}

export const readJourney = (ran) => {
  const answer = lastJson(ran.output)
  if (ran.status === 0 && answer?.passed === true)
    return { status: "PASS", evidence: `${answer.journey} passed, evidence ${answer.evidence}` }
  return { status: "FAIL", evidence: answer?.evidence ? `failed, evidence ${answer.evidence}` : tail(ran.output) }
}

const notFound = /Cannot find module|ERR_PNPM_NO_SCRIPT|Command "[^"]+" not found|No test files found|command not found/

export const notStarted = ({ status, output }) => status === 127 || notFound.test(plain(output))

export const why = (output) =>
  plain(output)
    .split("\n")
    .find((line) => notFound.test(line))
    ?.trim()
    .slice(0, 200) ?? tail(output, 1)
