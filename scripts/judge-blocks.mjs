import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { packageBuild } from "./package-build.mjs"

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const verify = path.join(repo, ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs")
const shots = path.join(repo, "scripts/judge-shots.mjs")
const usage = `usage:
  node scripts/judge-blocks.mjs render <folder> [block ...]
      draws each block in every style through the real editor and writes a judge folder:
      images/, images.json, judge.md (the rules) and manifest.json (what was judged)
  node scripts/judge-blocks.mjs record <folder> <answers.json> --vendor <vendor> --model <model>
      checks a judge's answers cover every rule in every image and writes
      packages/taste/files/verdicts/<block>/<model>.json for each block in the folder`

const stop = (message) => {
  process.stderr.write(`${message}\n`)
  process.exit(1)
}

const refuseOccupied = (folder) => {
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

const imageOf = (block, style) => `${block}-${style}.png`

const verifying = (args, env = process.env) =>
  execFileSync(process.execPath, [verify, ...args], {
    cwd: repo,
    env,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  })

export const judgeText = (sheets) => `If any file named below is missing, stop and report it; do not answer.

# Block judge

You check slide images against yes-or-no rules. This folder holds:

- \`images/\`, each a 1920 by 1080 slide that shows one block in one style, named \`<block>-<style>.png\`;
- \`images.json\`, which names the block each image shows.

Read only this file, \`images.json\` and the images.

View every image yourself and write every answer and its evidence yourself: no script may produce answers or templated evidence.

## What to do

1. Look at one image at a time and judge it on its own. Any image may break no rule, one rule or several.
2. Take the block from \`images.json\`. Answer every rule listed for that block below, and no other rule.
3. Answer "yes" when the image follows the rule and "no" when it breaks it. Judge only what you can see. When a rule cannot apply to this image, for example it asks about bars and the block has none, answer "yes".
4. For each answer, write one line of evidence: what in the image made you answer that way.
5. Answer every rule for every image. Do not skip one and do not answer "unsure".

${sheets
  .map(
    ({ block, rules }) =>
      `## Rules for ${block}\n\n| Rule id | Question |\n|---|---|\n${rules.map(({ id, rule }) => `| \`${id}\` | ${rule} |`).join("\n")}`,
  )
  .join("\n\n")}

## Output

Write one JSON object, keyed by image and then by rule id, to the file you were asked for:

\`\`\`json
{ "${imageOf(sheets[0].block, sheets[0].styles[0])}": { "${sheets[0].rules[0].id}": { "answer": "yes", "evidence": "one line of what you saw" } } }
\`\`\`

Every answer is exactly \`"yes"\` or \`"no"\`, lower case.
`

async function render(folder, names) {
  let rendered
  await commitFolder(folder, async (partial) => {
    const images = path.join(partial, "images")
    mkdirSync(images, { recursive: true })
    const { run } = JSON.parse(verifying(["launch"]).trim().split("\n").at(-1))
    try {
      const taste = await packageBuild(repo, "@airdesign/taste")
      const { sheetOf } = await packageBuild(repo, "@airdesign/taste", "testing/index.js")
      const sheets = (names.length > 0 ? names : taste.blocks().map(({ name }) => name)).map((name) => sheetOf(name))
      const { format, styles } = sheets[0]
      const env = {
        ...process.env,
        JUDGE_SHOTS: JSON.stringify({
          blocks: sheets.map(({ block, props }) => ({ block, props })),
          format,
          styles,
          out: images,
        }),
      }
      process.stdout.write(verifying(["journey", run, shots], env))
      const shown = Object.fromEntries(
        sheets.flatMap(({ block }) => styles.map((style) => [imageOf(block, style), block])),
      )
      writeFileSync(path.join(partial, "images.json"), `${JSON.stringify(shown, null, 1)}\n`)
      writeFileSync(path.join(partial, "judge.md"), judgeText(sheets))
      writeFileSync(path.join(partial, "manifest.json"), `${JSON.stringify({ sheets }, null, 1)}\n`)
      rendered = { shown, sheets }
      return [
        "images",
        ...Object.keys(shown).map((image) => path.join("images", image)),
        "images.json",
        "judge.md",
        "manifest.json",
      ]
    } finally {
      verifying(["stop", run])
    }
  })
  process.stdout.write(
    `${folder}: ${String(Object.keys(rendered.shown).length)} images of ${rendered.sheets.map(({ block }) => block).join(", ")}\n`,
  )
}

function record(folder, answersFile, { vendor, model }) {
  if (typeof vendor !== "string" || typeof model !== "string") return stop(usage)
  const { sheets } = JSON.parse(readFileSync(path.join(folder, "manifest.json"), "utf8"))
  const answers = JSON.parse(readFileSync(answersFile, "utf8"))
  const gaps = sheets.flatMap(({ block, styles, rules }) =>
    styles.flatMap((style) =>
      rules.flatMap(({ id }) => {
        const given = answers[imageOf(block, style)]?.[id]
        return (given?.answer === "yes" || given?.answer === "no") && typeof given.evidence === "string"
          ? []
          : [`${imageOf(block, style)} ${id}`]
      }),
    ),
  )
  if (gaps.length > 0) return stop(`The answers give no yes or no with evidence for:\n${gaps.join("\n")}`)
  const date = new Date().toISOString().slice(0, 10)
  for (const { block, definition, checklist, styles, rules } of sheets) {
    const verdict = {
      block,
      definition,
      checklist,
      judge: { vendor, model },
      date,
      answers: Object.fromEntries(
        styles.map((style) => [
          style,
          Object.fromEntries(rules.map(({ id }) => [id, answers[imageOf(block, style)][id]])),
        ]),
      ),
    }
    const file = path.join(
      repo,
      "packages/taste/files/verdicts",
      block,
      `${model.replaceAll(/[^a-z0-9.-]/gi, "-")}.json`,
    )
    mkdirSync(path.dirname(file), { recursive: true })
    writeFileSync(file, `${JSON.stringify(verdict, null, 2)}\n`)
    process.stdout.write(`${path.relative(repo, file)}\n`)
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, folder, ...rest] = process.argv.slice(2)
  const flag = (name) => {
    const at = rest.indexOf(`--${name}`)
    return at === -1 ? undefined : rest[at + 1]
  }
  try {
    if (command === "render" && folder !== undefined) await render(path.resolve(folder), rest)
    else if (command === "record" && folder !== undefined && rest[0] !== undefined)
      record(path.resolve(folder), path.resolve(rest[0]), { vendor: flag("vendor"), model: flag("model") })
    else stop(usage)
  } catch (error) {
    stop(error instanceof Error ? error.message : String(error))
  }
}
