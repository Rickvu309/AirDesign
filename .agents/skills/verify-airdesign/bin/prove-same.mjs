import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { openBrowser } from "./browser.mjs"
import { captureSides } from "./prove-views.mjs"
import { changedLines, pdfDifference, pdfPages, pngPictures, pptxDifference, savedLines } from "./same-read.mjs"
import { comparePictures } from "./views-sheet.mjs"
import { fileNames, screenNames } from "../views/same-journey.mjs"

const journey = fileURLToPath(new URL("../views/same-journey.mjs", import.meta.url))
const fileTitles = {
  made: "Saved file, as made",
  saved: "Saved file, after the walk",
  png: "PNG export",
  pdf: "PDF export",
  pptx: "PowerPoint export",
}
const shownLines = 4

const sideError = (side, kind, name) => {
  if (side.error !== undefined) return `not reached on ${side.name}: ${side.error.split("\n")[0].slice(0, 300)}`
  const got = side.manifest[kind]?.[name]
  if (got === undefined) return `not reached on ${side.name}: ${side.stopped ?? "the walk stopped before it"}`
  return got.error === undefined ? undefined : `not reached on ${side.name}: ${got.error}`
}

export async function pictureLines(pairs, compare, read = readFileSync) {
  const unequal = pairs.filter(([, before, after]) => !read(before).equals(read(after)))
  const results = await compare(unequal.map(([, before, after]) => [before, after]))
  return unequal.map(([name], at) => {
    const { error, size, share, same, where } = results[at]
    const place =
      where === undefined
        ? ""
        : `, inside ${String(where.w)}x${String(where.h)} at ${String(where.x)},${String(where.y)}`
    const how =
      error ??
      size ??
      `${same ? "faint, no pixel by more than 8 of 255" : `${(share * 100).toFixed(share < 0.001 ? 4 : 1)}% of pixels`}${place}`
    return `${name}: ${how}`
  })
}

const named = (before, after) => {
  const both = Object.keys(before).filter((name) => name in after)
  return {
    pairs: both.map((name) => [name, before[name], after[name]]),
    alone: changedLines(Object.keys(before), Object.keys(after)).map((line) => `${line} (only on one side)`),
  }
}

const savedFile = async (before, after) =>
  changedLines(...[before, after].map((file) => savedLines(JSON.parse(readFileSync(file, "utf8")))))

const readers = {
  made: savedFile,
  saved: savedFile,
  png: async (before, after, compare) => {
    const { pairs, alone } = named(...[before, after].map((file) => pngPictures(file, `${file}-pictures`)))
    return [...alone, ...(await pictureLines(pairs, compare))]
  },
  pdf: async (before, after, compare) => {
    const said = pdfDifference(before, after)
    if (said.length === 0) return []
    const { pairs, alone } = named(...[before, after].map((file) => pdfPages(file, `${file}-pages`)))
    return [...said, ...alone, ...(await pictureLines(pairs, compare))]
  },
  pptx: async (before, after) => pptxDifference(before, after),
}

export async function rowsOfSame(before, after, compare) {
  const rows = []
  const reached = (kind, name) => [before, after].map((side) => sideError(side, kind, name)).filter(Boolean)
  for (const name of screenNames) {
    const missing = reached("screens", name)
    if (missing.length > 0) {
      rows.push({ name, state: "failed", lines: missing })
      continue
    }
    const [left, right] = [before, after].map((side) => side.manifest.screens[name])
    const lines = [
      ...changedLines(left.words, right.words),
      ...(await pictureLines([["picture", left.picture, right.picture]], compare)),
    ]
    rows.push({ name, state: lines.length === 0 ? "same" : "differs", lines, files: [left.picture, right.picture] })
  }
  for (const kind of fileNames) {
    const name = fileTitles[kind]
    const missing = reached("files", kind)
    if (missing.length > 0) {
      rows.push({ name, state: "failed", lines: missing })
      continue
    }
    const files = [before, after].map((side) => side.manifest.files[kind].file)
    try {
      const lines = await readers[kind](...files, compare)
      rows.push({ name, state: lines.length === 0 ? "same" : "differs", lines, files })
    } catch (error) {
      rows.push({
        name,
        state: "failed",
        lines: [`could not be read: ${String(error?.message ?? error).split("\n")[0]}`],
      })
    }
  }
  return rows
}

const words = { same: "same", differs: "differs", failed: "FAILED" }

export const sameTable = (rows) =>
  rows.map(({ name, state, lines }) => {
    const more = lines.length > shownLines ? ` | and ${String(lines.length - shownLines)} more` : ""
    const first = lines.slice(0, shownLines).map((line) => line.slice(0, 160))
    return `${words[state].padEnd(8)} ${name}${lines.length === 0 ? "" : `: ${first.join(" | ")}${more}`}`
  })

export function wordingChanges(rows, namesUpTo = Infinity) {
  const where = new Map()
  for (const { name, lines } of rows.filter((row) => screenNames.includes(row.name)))
    for (const line of new Set(lines.filter((each) => /^[-+] /.test(each))))
      where.set(line, [...(where.get(line) ?? []), name])
  return [...where].map(
    ([line, names]) =>
      `${line}    [${names.length > namesUpTo ? `${String(names.length)} screens` : names.join("; ")}]`,
  )
}

export function sameVerdict(rows, names, file) {
  const count = (state) => rows.filter((row) => row.state === state)
  const [differs, failed] = [count("differs"), count("failed")]
  const listed = (found) => found.map(({ name }) => name).join(", ")
  const said = [
    `${String(count("same").length)} of ${String(rows.length)} the same on ${names.join(" and ")}`,
    differs.length > 0 && `${String(differs.length)} differ: ${listed(differs)}`,
    failed.length > 0 && `${String(failed.length)} not compared: ${listed(failed)}`,
    differs.length + failed.length > 0 && `every difference in ${file}`,
  ].filter(Boolean)
  return { status: differs.length + failed.length === 0 ? "PASS" : "FAIL", evidence: said.join("; ") }
}

const stopped = (side) => {
  const why = side.journey === undefined ? undefined : path.join(side.journey, "failure.txt")
  return why !== undefined && existsSync(why) ? readFileSync(why, "utf8").split("\n")[0].slice(0, 300) : undefined
}

export async function proveSame({ repo, base, head, limitSeconds = 30, say = () => {}, launch, tree }) {
  const stamp = `same-${new Date().toISOString().replace(/[:.]/g, "-")}-${String(process.pid)}`
  const out = path.join(os.homedir(), "tmp", "verify-airdesign", stamp)
  mkdirSync(out, { recursive: true })
  const short = (ref) => execFileSync("git", ["-C", repo, "rev-parse", "--short=8", ref], { encoding: "utf8" }).trim()
  const walked = await captureSides({
    repo,
    sides: [
      { key: "before", name: `base ${short(base)}`, ref: base },
      { key: "after", name: `head ${short(head ?? "HEAD")}`, ref: head },
    ],
    spec: { limitSeconds },
    out,
    journey,
    label: "same",
    launch,
    tree,
    say,
  })
  const [before, after] = walked.map((side) => ({ ...side, stopped: stopped(side) }))
  const browser = await openBrowser()
  let rows
  try {
    rows = await rowsOfSame(before, after, (pairs) => comparePictures(pairs, browser))
  } finally {
    await browser.close()
  }
  const file = path.join(out, "differences.md")
  const verdict = sameVerdict(rows, [before.name, after.name], file)
  const wording = wordingChanges(rows)
  const report = [
    `# ${before.name} (-) against ${after.name} (+)`,
    `${verdict.status}: ${verdict.evidence}`,
    ...(wording.length > 0 ? ["## Every changed line once, with its screens", ...wording] : []),
    ...rows.flatMap(({ name, state, lines, files }) => [
      `## ${name}: ${words[state]}`,
      ...lines,
      ...(state === "differs" ? [`Files: ${files.join(" against ")}`] : []),
    ]),
  ]
  writeFileSync(file, `${report.join("\n")}\n`)
  const lines = [
    ...sameTable(rows),
    ...(wording.length > 0 ? ["Every changed line once:", ...wordingChanges(rows, 3)] : []),
  ]
  return { ...verdict, lines, rows, file, out }
}
