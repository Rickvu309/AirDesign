export const areaOf = (file) => file.split("/").slice(0, 2).join("/")

export const summary = ({ deadFiles, deadUnits }) => {
  const areas = new Map()
  const areaFor = (file) => {
    const key = areaOf(file)
    if (!areas.has(key)) areas.set(key, { files: 0, fileLines: 0, units: 0, unitLines: 0 })
    return areas.get(key)
  }
  for (const each of deadFiles) {
    areaFor(each.file).files++
    areaFor(each.file).fileLines += each.lines
  }
  for (const each of deadUnits) {
    areaFor(each.file).units++
    areaFor(each.file).unitLines += each.lines
  }
  return new Map([...areas].sort(([a], [b]) => a.localeCompare(b)))
}

const covered = (tests) => (tests.length === 0 ? "" : `  (only tests: ${tests.join(", ")})`)

export const report = (dead) => {
  const { unusedExports } = dead
  const lines = ["Dead files:"]
  for (const each of dead.deadFiles) lines.push(`  ${each.file} (${each.lines} lines)${covered(each.tests)}`)
  lines.push("Dead declarations:")
  for (const each of dead.deadUnits)
    lines.push(
      `  ${each.file}:${each.line} ${each.names.join(", ") || "statement"} (${each.lines} lines)${covered(each.tests)}`,
    )
  lines.push("Unused exports:")
  for (const each of unusedExports)
    lines.push(`  ${each.file}:${each.line} ${each.names.join(", ")} (${each.lines} lines)`)
  lines.push("By area: files (lines), declarations (lines)")
  for (const [area, counts] of summary(dead))
    lines.push(`  ${area}: ${counts.files} (${counts.fileLines}), ${counts.units} (${counts.unitLines})`)
  lines.push(
    `${dead.deadFiles.length} dead files, ${dead.deadUnits.length} dead declarations, ${unusedExports.length} unused exports`,
  )
  return lines.join("\n")
}

export const keptFile = "tooling/source-checks/dead/kept.json"

const readBy = (tests) => `${tests.slice(0, 2).join(", ")}${tests.length > 2 ? `, and ${tests.length - 2} more` : ""}`

const fixFor = (tests) =>
  tests.length === 0
    ? "Remove it, or use it. If a later pull request will read it, add it in that pull request."
    : `Only tests read it (${readBy(tests)}). Remove it with its tests, move it under a testing folder, or use it in the product.`

export const findings = ({ deadFiles, deadUnits, unusedExports }) =>
  new Map([
    ...deadFiles.map((each) => [
      each.file,
      `${each.file} (${each.lines} lines) is read by no product code. ${fixFor(each.tests)}`,
    ]),
    ...deadUnits.flatMap((each) =>
      each.names.map((name) => [
        `${each.file}#${name}`,
        `${each.file}:${each.line} ${name} (${each.lines} lines) is read by no product code. ${fixFor(each.tests)}`,
      ]),
    ),
    ...unusedExports.flatMap((each) =>
      each.names.map((name) => [
        `${each.file}#${name}`,
        `${each.file}:${each.line} ${name} is exported and no other file reads it. Remove the export keyword; if nothing in the file reads it either, remove it, or use it. If a later pull request will read it, add it in that pull request.`,
      ]),
    ),
  ])

export const ceiling = (dead, kept) => {
  const found = findings(dead)
  return {
    fresh: [...found]
      .filter(([key]) => !(key in kept))
      .map(
        ([key, message]) =>
          `${message} To keep it on purpose, add this line to ${keptFile}: ${JSON.stringify(key)}: "<why it stays>",`,
      ),
    stale: Object.keys(kept)
      .filter((key) => !found.has(key))
      .map((key) => `${key} is listed in ${keptFile} but nothing reports it now. Delete its line.`),
    unexplained: Object.entries(kept)
      .filter(([, why]) => typeof why !== "string" || why.trim() === "")
      .map(([key]) => `${key} in ${keptFile} has no reason. Say why it stays.`),
  }
}
