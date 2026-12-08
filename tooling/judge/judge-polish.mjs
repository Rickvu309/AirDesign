import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"

import { captureShots, withRun } from "./judge-capture.mjs"
import { commitFolder, refuseOccupied } from "./judge-folder.mjs"
import { anchorsAt, freezeOrder, readOrder, recordGrades, tally, writeBlindFolder } from "./judge-grade.mjs"
import { contactSheets } from "./judge-images.mjs"
import { partCatalog } from "./judge-parts.mjs"
import { pngHash, readJson, writeJson } from "./judge-record.mjs"
import { packageBuild } from "../../scripts/package-build.mjs"

export const polishUsage = `  node tooling/judge/judge-blocks.mjs parts
      lists parts in use, most-used first, with the blocks that use them
  node tooling/judge/judge-blocks.mjs part-pages <folder> [part ...]
  node tooling/judge/judge-blocks.mjs sheets <folder> [block ...]
      captures part grids or block sheets and individual images in consulting, light, wide
  node tooling/judge/judge-blocks.mjs freeze <folder>
      freezes the current part and block order in order.json
  node tooling/judge/judge-blocks.mjs grade <folder> --anchors <dir> [--seed <seed>] [--order <dir>] [--parts <dir>] [--blocks <dir>]
      makes blind grading batches. Supply capture folders to grade only those captures; with neither, draw everything.
      Reuse the folder from freeze via --order when grading again.
  node tooling/judge/judge-blocks.mjs record-grades <folder> <answers.json> --vendor <vendor> --model <model>
      records a judge's answers saved directly in their original batch folder
  node tooling/judge/judge-blocks.mjs tally <folder>
      reports frozen-order grades and Ready counts, or gives the before-and-after decision
  node tooling/judge/judge-blocks.mjs compare <folder> --before <commit> --after <commit> [part ...] [--blocks a,b,...] [--anchors <dir>] [--seed <seed>]
      draws both commits and makes blind comparisons. Use block--variant for a named sample.
      Supply anchors to guide both sides' grades.`

const style = "consulting"
const commands = new Set(["parts", "part-pages", "sheets", "freeze", "grade", "record-grades", "tally", "compare"])
const print = (line) => process.stdout.write(`${line}\n`)
const image = (folder, name) => path.join(folder, `${name}.png`)
const run = (cwd, command, args) => execFileSync(command, args, { cwd, encoding: "utf8" })
const git = (cwd, args) => run(cwd, "git", args).trim()
const revision = (repo, ref) => git(repo, ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`])

function options(args, keys = []) {
  return parseArgs({
    args,
    options: Object.fromEntries(keys.map((key) => [key, { type: "string" }])),
    allowPositionals: true,
  })
}

function need(values, key) {
  if (!values[key]) throw new Error(`Supply --${key}.`)
  return values[key]
}

function selected(names, known, kind) {
  const chosen = [...new Set(names.length ? names : known)]
  for (const name of chosen) if (!known.includes(name)) throw new Error(`Unknown ${kind} ${name}.`)
  return chosen
}

async function catalog(repo) {
  run(repo, "pnpm", ["exec", "tsc", "-b", "packages/taste"])
  return partCatalog(repo)
}

const orderOf = ({ usage, blocks }) => ({ part: usage.map(({ name }) => name), block: blocks })

const directory = (out, kind, separate) => (separate ? path.join(out, kind) : out)

async function capture({ checkout, out, parts, blocks, inventory, separate = false, reference = false }) {
  for (const kind of ["part", "block"]) mkdirSync(directory(out, kind, separate), { recursive: true })
  const filename = (kind, name) => path.relative(out, image(directory(out, kind, separate), name))
  await withRun(checkout, async (runId) => {
    const requests = []
    if (blocks.length || reference) {
      const { blocks: available, sheetOf } = await inventory(checkout)
      const captures = blocks.map((selector) => {
        const [block, variant] = selector.split("--", 2)
        if (!available.has(block)) throw new Error(`Unknown block ${block}.`)
        return { block, variant, file: filename("block", selector) }
      })
      if (reference) captures.push({ block: "column", variant: "grouped", file: "reference.png" })
      for (const { block, variant, file } of captures) {
        const { props, companion } = sheetOf(block, "wide", variant)
        requests.push({
          block,
          props,
          companion,
          images: { [style]: file },
          whole: available.get(block).fills === "slide",
        })
      }
    }
    if (parts.length) {
      const { usage } = await partCatalog(checkout)
      selected(
        parts,
        usage.map(({ name }) => name),
        "part",
      )
    }
    captureShots(checkout, runId, {
      blocks: requests,
      parts: parts.map((name) => ({ name, image: filename("part", name) })),
      format: "wide",
      styles: [style],
      out,
    })
  })
}

async function captureFolder(folder, kind, wanted, { repo, inventory }) {
  refuseOccupied(folder)
  const names = selected(wanted, orderOf(await catalog(repo))[kind], kind)
  await commitFolder(folder, async (partial) => {
    await capture({
      checkout: repo,
      out: partial,
      parts: kind === "part" ? names : [],
      blocks: kind === "block" ? names : [],
      inventory,
    })
    if (kind === "block") contactSheets(partial, names)
    const captures = Object.fromEntries(names.map((name) => [name, pngHash(image(partial, name))]))
    writeJson(path.join(partial, "captures.json"), { kind, commit: revision(repo, "HEAD"), captures })
    return ["captures.json", ...names.map((name) => `${name}.png`), ...(kind === "block" ? ["sheets.md"] : [])]
  })
  print(`${folder} · ${names.length} ${kind} images`)
}

function captured(source, kind, known, commit) {
  const { kind: capturedKind, commit: capturedAt, captures } = readJson(path.join(source, "captures.json"))
  if (capturedKind !== kind || capturedAt !== commit)
    throw new Error(`${source}: expected ${kind} captures at ${commit}.`)
  return Object.entries(captures).map(([name, hash]) => {
    if (!known.includes(name)) throw new Error(`Unknown ${kind} ${name} in ${source}.`)
    const file = image(source, name)
    if (pngHash(file) !== hash) throw new Error(`${file} was changed.`)
    return { kind, name, file, images: 1 }
  })
}

async function grade(folder, values, { repo, inventory }) {
  const anchors = anchorsAt(path.resolve(need(values, "anchors")))
  refuseOccupied(folder)
  const current = orderOf(await catalog(repo))
  const commit = revision(repo, "HEAD")
  const order = values.order ? readOrder(path.resolve(values.order)) : current
  mkdirSync(path.dirname(folder), { recursive: true })
  const out = mkdtempSync(path.join(path.dirname(folder), ".grade-"))
  try {
    let subjects
    if (values.parts || values.blocks) {
      subjects = [
        ...(values.parts ? captured(path.resolve(values.parts), "part", current.part, commit) : []),
        ...(values.blocks ? captured(path.resolve(values.blocks), "block", current.block, commit) : []),
      ]
      await capture({ checkout: repo, out, parts: [], blocks: [], inventory, reference: true })
    } else {
      await capture({
        checkout: repo,
        out,
        parts: current.part,
        blocks: current.block,
        inventory,
        separate: true,
        reference: true,
      })
      subjects = Object.entries(current).flatMap(([kind, names]) =>
        names.map((name) => ({ kind, name, file: image(directory(out, kind, true), name), images: 1 })),
      )
    }
    await writeBlindFolder(folder, {
      mode: "grade",
      subjects,
      anchors,
      reference: path.join(out, "reference.png"),
      order,
      current,
      revisions: { graded: commit },
      seed: values.seed,
    })
  } finally {
    rmSync(out, { recursive: true, force: true })
  }
}

async function captureRevision(repo, commit, scratch, request) {
  git(repo, ["worktree", "add", "--detach", scratch, commit])
  try {
    execFileSync("pnpm", ["install", "--frozen-lockfile"], { cwd: scratch, stdio: ["ignore", 2, 2] })
    await capture({ ...request, checkout: scratch })
  } finally {
    git(repo, ["worktree", "remove", "--force", scratch])
  }
}

async function compare(folder, parts, values, { repo, inventory }) {
  const before = revision(repo, need(values, "before"))
  const after = revision(repo, need(values, "after"))
  const blocks = values.blocks ? [...new Set(values.blocks.split(","))] : []
  if (parts.length + blocks.length === 0) throw new Error("Name a part or block to compare.")
  refuseOccupied(folder)
  const anchors = values.anchors ? anchorsAt(path.resolve(values.anchors)) : []
  const scratch = mkdtempSync(path.join(path.dirname(repo), ".judge-revisions-"))
  try {
    for (const [side, commit] of Object.entries({ before, after }))
      await captureRevision(repo, commit, path.join(scratch, `checkout-${side}`), {
        out: path.join(scratch, side),
        parts,
        blocks,
        inventory,
        separate: true,
        reference: side === "before",
      })
    const pairs = (kind, names) =>
      names.map((name) => ({
        kind,
        name,
        before: image(directory(path.join(scratch, "before"), kind, true), name),
        after: image(directory(path.join(scratch, "after"), kind, true), name),
        images: 2,
      }))
    const subjects = [...pairs("part", parts), ...pairs("block", blocks)]
    await writeBlindFolder(folder, {
      mode: "compare",
      subjects,
      anchors,
      reference: path.join(scratch, "before", "reference.png"),
      revisions: { before, after },
      seed: values.seed,
    })
  } finally {
    rmSync(scratch, { recursive: true, force: true })
  }
}

export async function polish(command, target, args, context) {
  if (!commands.has(command)) return false
  const { repo } = context
  if (command === "parts") {
    if (target !== undefined) throw new Error("parts takes no arguments.")
    const { usage, blocks } = await catalog(repo)
    for (const { name, count, blocks: users } of usage) print(`${name}\t${count}\t${users.join(", ")}`)
    process.stderr.write(`${usage.length} parts in use across ${blocks.length} blocks.\n`)
    return true
  }
  if (!target || target.startsWith("--")) throw new Error(`${command} requires a folder.`)
  const folder = path.resolve(target)
  if (command === "part-pages" || command === "sheets") {
    const { positionals } = options(args)
    await captureFolder(folder, command === "sheets" ? "block" : "part", positionals, context)
  } else if (command === "freeze") {
    if (args.length) throw new Error("freeze takes only a folder.")
    const orderFile = path.join(folder, "order.json")
    if (existsSync(path.join(folder, "manifest.json"))) readOrder(folder)
    else freezeOrder(folder, orderOf(await catalog(repo)))
    print(orderFile)
  } else if (command === "grade") {
    const { values, positionals } = options(args, ["anchors", "seed", "order", "parts", "blocks"])
    if (positionals.length) throw new Error("grade takes only a folder and flags.")
    await grade(folder, values, context)
    print(folder)
  } else if (command === "compare") {
    const { values, positionals } = options(args, ["before", "after", "blocks", "anchors", "seed"])
    await compare(folder, [...new Set(positionals)], values, context)
    print(folder)
  } else if (command === "record-grades") {
    const { values, positionals } = options(args, ["vendor", "model"])
    if (positionals.length !== 1) throw new Error("Supply one answer file.")
    const vendor = need(values, "vendor")
    const model = need(values, "model")
    await catalog(repo)
    const { templatedEvidence } = await packageBuild(repo, "@airdesign/taste", "testing/verdict-evidence.js")
    print(recordGrades(folder, path.resolve(positionals[0]), { vendor, model, templatedEvidence }))
  } else {
    if (args.length) throw new Error("tally takes only a folder.")
    const { lines, result } = tally(folder)
    print(lines.join("\n"))
    if (result && result !== "pass") process.exitCode = 1
  }
  return true
}
