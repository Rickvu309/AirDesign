import fs from "node:fs"
import path from "node:path"

export const halvesFile = "tooling/specs/spec-halves.json"

export const readHalves = (root) => JSON.parse(fs.readFileSync(path.join(root, halvesFile), "utf8"))

const moduleIn = (root, spec) => {
  const directory = path.join(root, "specs", spec)
  if (!fs.existsSync(directory)) return null
  const tla = fs.readdirSync(directory).find((file) => file.endsWith(".tla"))
  return tla === undefined ? null : { directory, module: tla.slice(0, -".tla".length) }
}

const body = (text) =>
  text
    .split("\n")
    .filter((line) => !/^\s*\\\*/.test(line) && !/^-{4,} MODULE \w+ -{4,}$/.test(line))
    .map((line) => line.trimEnd())
    .filter((line) => line !== "")

const covered = (directory) => {
  const file = path.join(directory, "covers.json")
  if (!fs.existsSync(file)) return "[]"
  const { covers = [] } = JSON.parse(fs.readFileSync(file, "utf8"))
  return JSON.stringify(covers.map(({ file: covers, names }) => ({ covers, names })))
}

const timesIn = (text, part) => text.split(part).length - 1

export const halfFaults = (root, halves = readHalves(root), names = []) => {
  const faults = []
  for (const [half, { of, swaps }] of Object.entries(halves)) {
    if (names.length > 0 && !names.includes(half) && !names.includes(of)) continue
    const whole = moduleIn(root, of)
    const part = moduleIn(root, half)
    if (whole === null || part === null) {
      faults.push(`${halvesFile}: specs/${whole === null ? of : half} has no model`)
      continue
    }
    const read = (at, ending) => fs.readFileSync(path.join(at.directory, `${at.module}${ending}`), "utf8")
    let swapped = body(read(whole, ".tla")).join("\n")
    for (const [from, to] of swaps) {
      const times = timesIn(swapped, from)
      if (times !== 1) faults.push(`specs/${of}: the partition "${from}" appears ${String(times)} times, not once`)
      else swapped = swapped.replace(from, () => to)
    }
    const theirs = swapped.split("\n")
    const ours = body(read(part, ".tla"))
    const at = theirs.findIndex((line, index) => line !== ours[index])
    const differs = at === -1 ? (ours.length === theirs.length ? -1 : theirs.length) : at
    if (differs !== -1)
      faults.push(
        `specs/${half} is a half of specs/${of} and differs beyond its partition: "${(ours[differs] ?? "").trim()}" where specs/${of} has "${(theirs[differs] ?? "").trim()}". Make a rule change in both halves.`,
      )
    if (read(whole, ".cfg") !== read(part, ".cfg"))
      faults.push(
        `specs/${half}/${part.module}.cfg differs from specs/${of}/${whole.module}.cfg. Both halves check the same rules.`,
      )
    if (covered(whole.directory) !== covered(part.directory))
      faults.push(
        `specs/${half}/covers.json names other code than specs/${of}/covers.json. Both halves cover the same code.`,
      )
  }
  return faults
}
