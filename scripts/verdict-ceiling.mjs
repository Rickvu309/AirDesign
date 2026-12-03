import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { knowsMain } from "./checked.mjs"

export const ceilingFile = "packages/taste/files/verdict-ceiling.json"

export const readVerdictCeiling = (text) => {
  const value = JSON.parse(text)?.failingPairs
  if (!Number.isInteger(value) || value < 0) throw new Error(`${ceilingFile} failingPairs must be a whole number`)
  return value
}

export const verdictCeilingFault = ({ count, ceiling, mainCeiling }) => {
  if (count > ceiling) return `${count} failing verdict pairs, above the ceiling of ${ceiling} in ${ceilingFile}`
  if (count < ceiling) return `${count} failing verdict pairs: lower failingPairs to ${count} in ${ceilingFile}`
  if (mainCeiling !== undefined && ceiling > mainCeiling)
    return `failingPairs ${ceiling} is above origin/main (${mainCeiling}); it only goes down`
  return undefined
}

const run = () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
  const ceiling = readVerdictCeiling(readFileSync(path.join(root, ceilingFile), "utf8"))
  if (!knowsMain(root)) {
    console.error("origin/main is missing, so the verdict ceiling cannot be compared")
    return 1
  }
  const shown = spawnSync("git", ["show", `origin/main:${ceilingFile}`], { cwd: root, encoding: "utf8" })
  const mainCeiling = shown.status === 0 ? readVerdictCeiling(shown.stdout) : undefined
  const fault = verdictCeilingFault({ count: ceiling, ceiling, mainCeiling })
  if (fault !== undefined) {
    console.error(fault)
    return 1
  }
  console.log(
    `verdict failingPairs ${ceiling}${mainCeiling === undefined ? " (none on origin/main yet)" : `, origin/main allows ${mainCeiling}`}`,
  )
  return 0
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = run()
