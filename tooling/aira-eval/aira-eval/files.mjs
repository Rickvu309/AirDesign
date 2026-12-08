import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

export const readJson = (file) => JSON.parse(readFileSync(file, "utf8"))
export const writeJson = (file, value) => writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`)

export function armRuns(folder) {
  const manifest = path.join(folder, "arm.json")
  const names = existsSync(manifest)
    ? expectedRuns(readJson(manifest))
    : readdirSync(folder, { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map(({ name }) => name)
  return names
    .map((name) => {
      const dir = path.join(folder, name)
      return { ...readJson(path.join(dir, "run.json")), dir }
    })
    .sort((a, b) => a.brief.localeCompare(b.brief) || a.sample - b.sample)
}

export function newFolder(folder) {
  mkdirSync(path.dirname(folder), { recursive: true })
  mkdirSync(folder)
}

function expectedRuns({ briefIds, runs }) {
  return briefIds.flatMap((id) => Array.from({ length: runs }, (_, i) => `${id}-${i + 1}`))
}
