import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import zlib from "node:zlib"

export const carriedVariable = "AIRDESIGN_CARRIED"
export const carriedFile = "seconds.json"

export const carriedPlaces = {
  unit: (root, name) => path.join(root, name),
  spec: (root, name) => path.join(root, "tests/browser", name),
}
const kinds = Object.keys(carriedPlaces)
const unitReport = "unit-seconds.json"
const browserReport = "browser-timings.json"

const tenth = (seconds) => Math.round(seconds * 10) / 10

export const carriedSeconds = (carried, measured) => ({
  ...carried,
  ...Object.fromEntries(
    Object.entries(measured).map(([name, seconds]) => [
      name,
      carried[name] === undefined ? seconds : tenth((carried[name] + seconds) / 2),
    ]),
  ),
})

export const packCarried = (records) => zlib.gzipSync(JSON.stringify(records), { level: 9 }).toString("base64")

export const unpackCarried = (packed) =>
  packed ? JSON.parse(zlib.gunzipSync(Buffer.from(packed, "base64")).toString("utf8")) : {}

export const readCarried = (kind, env = process.env) => unpackCarried(env[carriedVariable])[kind] ?? {}

const sorted = (record) => Object.fromEntries(Object.entries(record).toSorted(([a], [b]) => (a < b ? -1 : 1)))

export const presentCarried = (records, root) =>
  Object.fromEntries(
    kinds.map((kind) => [
      kind,
      sorted(
        Object.fromEntries(
          Object.entries(records[kind] ?? {}).filter(([name]) => fs.existsSync(carriedPlaces[kind](root, name))),
        ),
      ),
    ]),
  )

export const keptCarried = (folder) => {
  const file = path.join(folder, carriedFile)
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : {}
}

const readReport = (file) => {
  try {
    return [JSON.parse(fs.readFileSync(file, "utf8"))]
  } catch {
    return []
  }
}

const reports = (folder, name) =>
  fs.existsSync(folder)
    ? fs
        .readdirSync(folder, { recursive: true })
        .filter((file) => path.basename(file) === name)
        .toSorted()
        .flatMap((file) => readReport(path.join(folder, file)))
    : []

export const measuredUnitSeconds = (folder) =>
  Object.assign({}, ...reports(folder, unitReport).map(({ seconds }) => seconds))

export const measuredSpecSeconds = (folder) => {
  const files = new Map()
  for (const { status, tests } of reports(folder, browserReport)) {
    if (status !== "passed") continue
    for (const test of tests) {
      const file = files.get(test.file) ?? { kept: true, milliseconds: 0 }
      file.kept &&= test.status === test.expectedStatus
      file.milliseconds += test.duration
      files.set(test.file, file)
    }
  }
  return Object.fromEntries(
    [...files].filter(([, file]) => file.kept).map(([name, file]) => [name, tenth(file.milliseconds / 1000)]),
  )
}

export const foldCarried = (folder, downloaded, env = process.env) => {
  const measured = { unit: measuredUnitSeconds(downloaded), spec: measuredSpecSeconds(downloaded) }
  const records = Object.fromEntries(
    kinds.map((kind) => [kind, sorted(carriedSeconds(readCarried(kind, env), measured[kind]))]),
  )
  fs.mkdirSync(folder, { recursive: true })
  fs.writeFileSync(path.join(folder, carriedFile), `${JSON.stringify(records)}\n`)
  return { unit: Object.keys(measured.unit).length, spec: Object.keys(measured.spec).length }
}

const say = (file, line) => {
  if (file) fs.appendFileSync(file, `${line}\n`)
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [action, folder, downloaded] = process.argv.slice(2)
  if (action === "pack") {
    const records = presentCarried(keptCarried(folder), process.cwd())
    const packed = packCarried(records)
    say(process.env.GITHUB_OUTPUT, `carried=${packed}`)
    say(process.env.GITHUB_ENV, `${carriedVariable}=${packed}`)
    console.log(
      `carried seconds: ${String(Object.keys(records.unit).length)} unit test files and ${String(Object.keys(records.spec).length)} browser spec files, ${String(packed.length)} characters packed`,
    )
  } else if (action === "fold") {
    const { unit, spec } = foldCarried(folder, downloaded)
    say(process.env.GITHUB_OUTPUT, `measured=${String(unit + spec)}`)
    console.log(`carried seconds: ${String(unit)} unit test files and ${String(spec)} browser spec files measured`)
  } else {
    console.error("usage: node scripts/carried-seconds.mjs pack <folder> | fold <folder> <downloaded>")
    process.exit(1)
  }
}
