import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { check } from "recheck"
import { apiReach, patternKey, productRegexSites, reachedFrom } from "./regex-sites.mjs"

export const boundFile = "tests/regex-bound.json"
export const writeVariable = "AIRDESIGN_REGEX_WRITE"
const parallel = 8
const checkMilliseconds = 60_000

export const readBound = (text) => {
  const parsed = JSON.parse(text)
  return { checked: parsed.checked ?? {}, held: parsed.held ?? {} }
}

const sorted = (record) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))

export const writeBound = ({ checked, held }) =>
  `${JSON.stringify({ checked: sorted(checked), held: sorted(Object.fromEntries(Object.entries(held).map(([file, keys]) => [file, [...keys].sort()]))) }, null, 2)}\n`

const split = (key) => {
  const end = key.lastIndexOf("/")
  return { source: key.slice(1, end), flags: key.slice(end + 1) }
}

export const recheckKey = async (key) => {
  if (!key.startsWith("/")) return { verdict: "unread" }
  const { source, flags } = split(key)
  try {
    const result = await check(source, flags, { timeout: checkMilliseconds, randomSeed: 0 })
    if (result.status === "safe") return { verdict: "safe" }
    if (result.status === "vulnerable") return { verdict: result.complexity.type, attack: result.attack }
    return { verdict: "unknown" }
  } catch {
    return { verdict: "unknown" }
  }
}

export const verdictsOf = async (keys, checked, recheck = recheckKey) => {
  const live = keys.filter((key) => checked[key] === undefined)
  const found = {}
  const queue = [...live]
  await Promise.all(
    Array.from({ length: parallel }, async () => {
      for (let key = queue.shift(); key !== undefined; key = queue.shift()) found[key] = (await recheck(key)).verdict
    }),
  )
  return { verdicts: { ...checked, ...found }, live }
}

const printable = (text) => JSON.stringify(text)

export const attackShape = (attack) =>
  attack === undefined
    ? "no attack string was named"
    : [
        ...attack.pumps.map((pump) =>
          [pump.prefix === "" ? undefined : `${printable(pump.prefix)}, then`, `${printable(pump.pump)} repeated`]
            .filter(Boolean)
            .join(" "),
        ),
        ...(attack.suffix === "" ? [] : [`then ${printable(attack.suffix)}`]),
      ].join(", ")

const fixAdvice =
  "Rewrite it so no two neighbouring parts can match the same characters (write `\\s*(?!\\s)(.*)` for `\\s*(.*)`, `[^\\s/]\\S*` for `[^\\s/]+\\S*`), or read the text with indexOf"

const unreadAdvice =
  "Build it from literals, String.raw text, module constants and constant arrays joined with a literal, so this check can read it, or read the text with indexOf"

export const faultsOf = ({ sites, verdicts, reached, held }) => {
  const faults = []
  for (const site of sites) {
    const key = patternKey(site)
    const verdict = verdicts[key]
    if (verdict === "safe") continue
    const where = `${site.file}:${site.line} ${key}`
    if (verdict === "exponential") faults.push({ key, where, verdict })
    else if (reached(site.file) && !(held[site.file] ?? []).includes(key)) faults.push({ key, where, verdict })
  }
  return faults
}

export const ceilingFaults = (held, mainHeld) =>
  mainHeld === undefined
    ? []
    : Object.entries(held).flatMap(([file, keys]) =>
        keys
          .filter((key) => !(mainHeld[file] ?? []).includes(key))
          .map(
            (key) =>
              `${file} ${key} is held here but not on origin/main; the held list only shrinks, so fix the pattern instead`,
          ),
      )

export const mainBound = (root) => {
  try {
    return readBound(
      execFileSync("git", ["show", `origin/main:${boundFile}`], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      }),
    )
  } catch {
    return undefined
  }
}

export const keptBound = ({ sites, verdicts, reached, held }) => {
  const present = new Set(sites.map(patternKey))
  const checked = Object.fromEntries(Object.entries(verdicts).filter(([key]) => present.has(key)))
  const stillHeld = {}
  for (const site of sites) {
    const key = patternKey(site)
    if (verdicts[key] === "safe" || verdicts[key] === "exponential" || !reached(site.file)) continue
    if (!(held[site.file] ?? []).includes(key)) continue
    stillHeld[site.file] = [...new Set([...(stillHeld[site.file] ?? []), key])]
  }
  return { checked, held: stillHeld }
}

export const regexBound = async (root, env = process.env) => {
  const file = path.join(root, boundFile)
  const bound = readBound(fs.readFileSync(file, "utf8"))
  const sites = productRegexSites(root)
  const reached = reachedFrom(apiReach(root))
  const { verdicts, live } = await verdictsOf([...new Set(sites.map(patternKey))], bound.checked)
  const faults = faultsOf({ sites, verdicts, reached, held: bound.held })
  const explained = await Promise.all(
    faults.map(async (fault) => {
      if (fault.verdict === "unread")
        return `${fault.where} is built from values this check cannot read, so nobody checked how it backtracks. ${unreadAdvice}.`
      const { attack } = await recheckKey(fault.key)
      return `${fault.where} is ${fault.verdict}: an input of ${attackShape(attack)} makes it backtrack. ${fixAdvice}.`
    }),
  )
  const main = mainBound(root)
  const ceiling = ceilingFaults(bound.held, main?.held)
  if (env[writeVariable] === "1")
    fs.writeFileSync(file, writeBound(keptBound({ sites, verdicts, reached, held: bound.held })))
  return { sites: sites.length, patterns: Object.keys(verdicts).length, live, faults: [...explained, ...ceiling] }
}
