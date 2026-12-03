import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs"
import path from "node:path"

import { readJson, writeJson } from "./judge-record.mjs"
import { selfCheck, selfCheckHeading } from "./judge-sheet.mjs"

export const refuseOccupied = (folder) => {
  const entry = statSync(folder, { throwIfNoEntry: false })
  if (entry && (!entry.isDirectory() || readdirSync(folder).length > 0))
    throw new Error(`Refusing to render into ${folder}: it already contains files.`)
}

export const commitFolder = async (folder, write) => {
  const partial = `${folder}.partial`
  refuseOccupied(folder)
  mkdirSync(path.dirname(partial), { recursive: true })
  mkdirSync(partial)
  try {
    const required = await write(partial)
    const missing = required.filter((file) => !existsSync(path.join(partial, file)))
    if (missing.length > 0) throw new Error(`Cannot commit ${folder}: missing ${missing.join(", ")}.`)
    refuseOccupied(folder)
    try {
      renameSync(partial, folder)
    } catch (error) {
      if (error.code === "EEXIST" || error.code === "ENOTEMPTY")
        throw new Error(`Refusing to render into ${folder}: it already contains files.`)
      throw error
    }
  } catch (error) {
    rmSync(partial, { recursive: true, force: true })
    throw error
  }
}

export async function copyFolder(from, to, { move = false } = {}) {
  const manifestFile = path.join(from, "manifest.json")
  if (!existsSync(manifestFile) || !existsSync(path.join(from, "judge.md")))
    throw new Error(`${from} is not a frozen judge folder.`)
  await commitFolder(to, (partial) => {
    cpSync(from, partial, { recursive: true, filter: (file) => path.relative(from, file) !== "answers.json" })
    const manifest = readJson(path.join(partial, "manifest.json"))
    writeJson(path.join(partial, "manifest.json"), { ...manifest, folder: to })
    const judge = readFileSync(path.join(partial, "judge.md"), "utf8")
    const at = judge.indexOf(selfCheckHeading)
    if (at >= 0) writeFileSync(path.join(partial, "judge.md"), `${judge.slice(0, at)}${selfCheck(manifest)}`)
    return ["images", "images.json", "judge.md", "manifest.json"]
  })
  if (move) rmSync(from, { recursive: true, force: true })
  process.stdout.write(`${to}: ${move ? "moved" : "copied"} from ${from}.\n`)
}
