import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { cleaning, launchAt, newCleanup } from "./proof.mjs"
import { cachedTree } from "./views-trees.mjs"
import { readExports } from "./views-files.mjs"
import { comparePictures, drawSheet } from "./views-sheet.mjs"
import { judgePages, shapesTable } from "./views-pages.mjs"
import { openBrowser } from "./browser.mjs"
import { lastJson, tail } from "./prove-readers.mjs"

const cli = fileURLToPath(new URL("./verify-airdesign.mjs", import.meta.url))
const viewsJourney = fileURLToPath(new URL("../views/views-journey.mjs", import.meta.url))
const scratchRoot = path.join(os.homedir(), "tmp", "verify-airdesign-scratch")
const stylesDir = "packages/taste/files/procedures/choose-style/styles"

export const viewTitles = {
  editor: "Editor canvas",
  thumbnail: "Slide list thumbnail",
  grid: "Grid view",
  present: "Present mode",
  guest: "Guest link",
  chat: "Chat deck view",
  server: "Server painter, no tab open",
  pdf: "PDF export",
  png: "PNG export",
  pptx: "PowerPoint export",
}
export const exportViews = ["pdf", "png", "pptx"]

export function viewsScript(what, { exists = existsSync, read = (file) => readFileSync(file, "utf8") } = {}) {
  if (exists(what) && statSync(what).isFile()) return { label: path.basename(what), script: read(what) }
  if (!/^[a-z0-9][a-z0-9-]*$/.test(what))
    throw new Error(
      `--views takes a block or kit piece name, or a script file an agent would send (a part has no page an agent can place: draw a block that uses it); ${what} is neither`,
    )
  const name = JSON.stringify(what)
  return {
    label: what,
    script: [
      'const s = insert({ kind: "slide" })',
      `try { insert({ kind: "block", block: ${name}, parent: s }) } catch (error) { copy({ from: ${JSON.stringify(`kit/${what}`)}, parent: s }) }`,
      "s",
    ].join("\n"),
  }
}

export function judgedStyles(
  repo,
  ref = "HEAD",
  list = (args) => execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" }),
) {
  return list(["ls-tree", `${ref}:${stylesDir}`])
    .split("\n")
    .map((line) => line.split("\t").at(-1))
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -5))
    .sort()
}

const percent = (share) => `${(share * 100).toFixed(share < 0.001 ? 3 : 1)}%`

const oneLine = (text) => {
  const [first, ...rest] = String(text).split("\n")
  const cause = rest.find((line) => /\berror\b/i.test(line))
  return cause === undefined ? first.slice(0, 240) : `${first.slice(0, 200)} | ${cause.trim().slice(0, 200)}`
}

export function cellOf(side, style, view) {
  if (side.error !== undefined) return { error: oneLine(side.error), side: true }
  const drawn = side.manifest?.styles?.[style]
  if (drawn === undefined) return { error: `${side.name}: the journey stopped before ${style}` }
  if (drawn.error !== undefined) return { error: drawn.error }
  if (drawn.refused !== undefined)
    return side.key === "before" ? { fresh: `new: ${drawn.refused}` } : { error: `refused: ${drawn.refused}` }
  if (side.absent?.includes(view))
    return side.key === "before" ? { fresh: "new: a page there does not have it" } : { absent: true }
  const got = drawn.views?.[view]
  if (got === undefined) return { error: `${view} was not reached` }
  if (got.error !== undefined) return { error: got.error }
  if (!exportViews.includes(view)) return { picture: got.file }
  const read = side.readExport(view, got.file)
  return {
    picture: read.picture,
    valid: read.valid,
    why: read.why,
    file: got.file,
    ...(read.points && { points: read.points }),
  }
}

export function rowOf(view, styles, before, after, compared, noun = "styles") {
  const faults = []
  const differs = []
  const freshNames = []
  styles.forEach((style, at) => {
    const [left, right] = [before[at], after[at]]
    for (const [cell, who] of [
      [left, "main"],
      [right, "head"],
    ]) {
      if (cell.absent) continue
      if (cell.side) faults.push(cell.error)
      else if (cell.error) faults.push(`${who} ${style}: ${oneLine(cell.error)}`)
      else if (cell.valid === false && who === "head") faults.push(`head ${style}: ${cell.why}`)
      else if (!cell.fresh && cell.picture === undefined) faults.push(`${who} ${style}: no picture (${cell.why})`)
      if (who === "head") faults.push(...(cell.faults ?? []).map((fault) => `head ${style}: ${fault}`))
    }
    if (left.fresh) freshNames.push(style)
    const result = compared[at]
    if (result?.error) faults.push(`${style}: ${result.error}`)
    else if (result && !result.same) differs.push(`${style} ${result.size ?? percent(result.share)}`)
  })
  const mainInvalid = before
    .map((cell, at) => (cell.valid === false ? `${styles[at]}: ${cell.why}` : undefined))
    .filter(Boolean)
  const absent = after.length > 0 && after.every((cell) => cell.absent)
  const valid = exportViews.includes(view)
    ? absent
      ? "not offered"
      : after.some((cell) => cell.error)
        ? "not drawn"
        : after.every((cell) => cell.valid)
          ? `valid on head (${after.find((cell) => cell.why)?.why ?? "checked"})`
          : "INVALID on head"
    : undefined
  const fresh = freshNames.length
  const cells = [...before, ...after].filter((cell) => !cell.fresh && !cell.absent)
  const painted = cells.filter((cell) => !cell.error && cell.picture !== undefined).length
  const newOnes = fresh > 0 && fresh < styles.length ? `; new on head: ${freshNames.join(", ")}` : ""
  const unique = [...new Set(faults)]
  const verdict =
    unique.length > 0
      ? `FAILED: ${unique[0]}${unique.length > 1 ? ` and ${String(unique.length - 1)} more` : ""}`
      : absent
        ? "not offered"
        : fresh === styles.length
          ? `new on head in ${String(styles.length)} ${noun}`
          : differs.length === 0
            ? `same in ${String(styles.length - fresh)} of ${String(styles.length - fresh)}${newOnes}`
            : `differs in ${String(differs.length)} of ${String(styles.length - fresh)}: ${differs.join(", ")}${newOnes}`
  return {
    view,
    title: viewTitles[view],
    failed: faults.length > 0,
    painted,
    expected: cells.length,
    differs: differs.length,
    fresh,
    verdict,
    valid,
    mainInvalid,
    faults,
  }
}

export function viewsTable(rows, styles, noun = "styles") {
  return [
    `| view | ${String(styles.length)} ${noun}, main against head | export file |`,
    "| --- | --- | --- |",
    ...rows.map(
      (row) =>
        `| ${row.title} | ${row.verdict} | ${row.valid ?? ""}${row.mainInvalid.length > 0 ? `; main invalid: ${row.mainInvalid.join(", ")}` : ""} |`,
    ),
  ]
}

export function viewsVerdict(rows, sheet) {
  const failed = rows.filter((row) => row.failed)
  const missing = Object.keys(viewTitles).filter((view) => !rows.some((row) => row.view === view))
  const count = (key) => rows.reduce((sum, row) => sum + (row[key] ?? 0), 0)
  const painted = `painted ${String(count("painted"))} of ${String(count("expected"))} pictures in ${String(rows.length)} of ${String(Object.keys(viewTitles).length)} views`
  if (missing.length > 0)
    return { status: "FAIL", evidence: `${painted}; no row for ${missing.join(", ")}; sheet ${sheet}` }
  if (failed.length > 0) {
    const verdicts = [...new Set(failed.map((row) => row.verdict))]
    const said =
      verdicts.length === 1 && failed.length > 1
        ? `${String(failed.length)} views ${verdicts[0]}`
        : failed.map((row) => `${row.view} ${row.verdict}`).join("; ")
    return { status: "FAIL", evidence: `${painted}; ${said.slice(0, 600)}; sheet ${sheet}` }
  }
  const differ = rows.filter((row) => row.differs > 0).map((row) => `${row.view} ${String(row.differs)}`)
  const fresh = rows.every((row) => row.fresh > 0)
  const said =
    [differ.length > 0 && `differ from main: ${differ.join(", ")}`, fresh && "new on head"]
      .filter(Boolean)
      .join("; ") || "every view the same as main"
  return { status: "PASS", evidence: `${painted}, exports valid, ${said}; sheet ${sheet}` }
}

const exec = (command, args, env) =>
  new Promise((resolve) => {
    const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ["ignore", "pipe", "pipe"] })
    let output = ""
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))
    child.on("error", (error) => resolve({ status: 127, output: `${output}${error.message}\n` }))
    child.on("close", (status) => resolve({ status: status ?? 1, output }))
  })

const stateOf = (run) => JSON.parse(readFileSync(path.join(scratchRoot, run, "state.json"), "utf8"))

async function draw(side, spec, out, journey) {
  const folder = path.join(out, side.key)
  const file = path.join(out, `${side.key}-spec.json`)
  writeFileSync(
    file,
    JSON.stringify({ ...spec, out: folder, pageFile: spec.pages && { absent: spec.pages[side.key] } }),
  )
  const ran = await exec(process.execPath, [cli, "journey", side.run, journey], {
    VERIFY_AIRDESIGN_REPO: side.repo,
    VIEWS_SPEC: file,
  })
  const manifest = path.join(folder, "manifest.json")
  if (!existsSync(manifest))
    return { error: `${side.name}: ${path.basename(journey)} wrote nothing: ${tail(ran.output)}` }
  return { manifest: JSON.parse(readFileSync(manifest, "utf8")), journey: lastJson(ran.output)?.evidence }
}

export async function captureSides({
  repo,
  sides,
  spec,
  out,
  journey = viewsJourney,
  label = "views",
  launch = launchAt,
  tree = cachedTree,
  say,
}) {
  const cleanup = newCleanup()
  const runtime = { repo }
  return cleaning({
    cleanup,
    keep: false,
    runtime,
    body: async () => {
      const clock = Date.now()
      const start = async (side) => {
        if (side.ref === undefined) return launch(repo, true, cleanup)
        const commit = execFileSync("git", ["-C", repo, "rev-parse", "--verify", `${side.ref}^{commit}`], {
          encoding: "utf8",
        }).trim()
        return tree(repo, commit, { launch, cleanup })
      }
      const started = await Promise.allSettled(sides.map(start))
      const ready = sides.map((side, at) => {
        const done = started[at]
        if (done.status === "rejected")
          return {
            ...side,
            error: `${side.name} stack did not start: ${String(done.reason?.message ?? done.reason).slice(0, 300)}`,
          }
        const state = stateOf(done.value)
        return { ...side, run: done.value, repo: state.repo ?? repo, commit: state.commit }
      })
      say(`${label}: both stacks up in ${String(Math.round((Date.now() - clock) / 1000))} s`)
      const drawn = []
      for (const side of ready) {
        if (side.error !== undefined) {
          drawn.push(side)
          continue
        }
        const at = Date.now()
        drawn.push({ ...side, ...(await draw(side, spec, out, journey)) })
        const kind = spec.pages ? "page sizes" : "styles"
        const what = spec.styles === undefined ? "walked" : `drew ${spec.styles.length} ${kind} on`
        say(`${label}: ${what} ${side.name} in ${String(Math.round((Date.now() - at) / 1000))} s`)
      }
      return drawn
    },
  })
}

export async function proveViews({
  repo,
  what,
  styles,
  pages,
  base,
  head,
  limitSeconds = 90,
  say = () => {},
  launch,
  tree,
}) {
  const out = path.join(
    os.homedir(),
    "tmp",
    "verify-airdesign",
    `views-${new Date().toISOString().replace(/[:.]/g, "-")}-${String(process.pid)}`,
  )
  mkdirSync(out, { recursive: true })
  const { label, script } = viewsScript(what)
  const chosen = pages?.sizes.map(({ name }) => name) ?? styles ?? judgedStyles(repo, head ?? "HEAD")
  const noun = pages ? "sizes" : "styles"
  const short = (ref) => execFileSync("git", ["-C", repo, "rev-parse", "--short=8", ref], { encoding: "utf8" }).trim()
  const sides = [
    { key: "before", name: `main ${short(base)}`, ref: base },
    { key: "after", name: `head ${short(head ?? "HEAD")}`, ref: head },
  ]
  const drawn = await captureSides({
    repo,
    sides,
    spec: { script, styles: chosen, limitSeconds, ...(pages && { pages: pages.absent }) },
    out,
    launch,
    tree,
    say,
  })
  const exported = drawn.flatMap((side) =>
    Object.values(side.manifest?.styles ?? {}).flatMap((style) =>
      exportViews.filter((view) => style.views?.[view]?.file).map((view) => ({ view, file: style.views[view].file })),
    ),
  )
  const clock = Date.now()
  const files = readExports(exported, { profile: path.join(out, "lo-profile") })
  say(`views: read ${String(exported.length)} export files in ${String(Math.round((Date.now() - clock) / 1000))} s`)
  const [before, after] = drawn.map((side) => ({
    ...side,
    absent: pages?.absent[side.key],
    readExport: (_, file) => files.get(file),
  }))
  const views = Object.keys(viewTitles)
  const cells = (side) => views.map((view) => chosen.map((style) => cellOf(side, style, view)))
  const left = cells(before)
  let right = cells(after)
  const compareClock = Date.now()
  const browser = await openBrowser()
  let rows
  try {
    if (pages) right = await judgePages(right, pages.sizes, views, browser)
    rows = []
    for (const [index, view] of views.entries()) {
      const pairs = chosen.map((_, at) => [left[index][at].picture, right[index][at].picture])
      const both = pairs.map((pair) => pair.every(Boolean))
      const results = await comparePictures(
        pairs.filter((_, at) => both[at]),
        browser,
      )
      const compared = both.map((has) => (has ? results.shift() : undefined))
      rows.push({
        ...rowOf(view, chosen, left[index], right[index], compared, noun),
        before: left[index],
        after: right[index],
      })
    }
  } finally {
    await browser.close()
  }
  say(
    `views: compared ${String(views.length * chosen.length)} pairs in ${String(Math.round((Date.now() - compareClock) / 1000))} s`,
  )
  const retired = chosen.filter((style) => drawn.some((side) => side.manifest?.styles?.[style]?.retired))
  const caption = (style, cell) =>
    `${style}${retired.includes(style) ? " colours" : ""}${cell.fresh ? ", new" : cell.valid === false ? ", INVALID" : ""}${cell.shape ? `, ${cell.shape}${cell.faults.length > 0 ? " WRONG" : ""}` : ""}`
  const sheetRows = rows.map((row) => ({
    title: row.title,
    verdict: row.verdict,
    before: row.before.map((cell, at) => ({
      ...cell,
      caption: caption(chosen[at], cell),
      text: cell.fresh ? "new on head: main refuses it" : (cell.error ?? cell.why ?? ""),
    })),
    after: row.after.map((cell, at) => ({
      ...cell,
      caption: caption(chosen[at], cell),
      text: cell.absent ? "not offered" : (cell.error ?? cell.why ?? ""),
    })),
  }))
  const sheet = await drawSheet({
    rows: sheetRows,
    styles: chosen,
    labels: {
      title: `${label}: every view, ${before.name} left, ${after.name} right`,
      before: before.name,
      after: after.name,
    },
    out,
    pages: pages?.sizes,
  })
  const table = [
    ...viewsTable(rows, chosen, noun),
    ...(pages ? ["", ...shapesTable(rows, pages.sizes)] : []),
    ...(retired.length > 0
      ? ["", `Retired styles, drawn as the offered style with their colours and fonts: ${retired.join(", ")}`]
      : []),
  ]
  writeFileSync(
    path.join(out, "views.md"),
    `${[`# ${label}: ${before.name} against ${after.name}`, "", ...table, "", `Sheet: ${sheet}`].join("\n")}\n`,
  )
  return { ...viewsVerdict(rows, sheet), table, sheet, out }
}
