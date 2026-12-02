import { mkdirSync, writeFileSync } from "node:fs"
import path from "node:path"
import { parseArgs } from "node:util"
import { blindPairs } from "./aira-eval/blind.mjs"
import { tallyFiles } from "./aira-eval/tally.mjs"
import { runArm } from "./aira-eval/run.mjs"
import { writeScore } from "./aira-eval/score.mjs"

const usage = `pnpm aira-eval run --arm LABEL [--brief ID,ID] [--runs 3] [--out DIR]
  [--model-key-env NAME] [--model MODEL] [--effort EFFORT] [--timeout-ms 600000] [--no-build]
pnpm aira-eval score ARM_DIR [--out DIR]
pnpm aira-eval pairs ARM_A ARM_B --out DIR
pnpm aira-eval tally KEY_JSON VERDICTS_JSON [--titles VERDICTS_JSON] [--out FILE]
`
const options = {
  arm: { type: "string" },
  brief: { type: "string" },
  runs: { type: "string" },
  out: { type: "string" },
  "model-key-env": { type: "string" },
  model: { type: "string" },
  effort: { type: "string" },
  "timeout-ms": { type: "string" },
  "no-build": { type: "boolean" },
}

try {
  const [action, ...args] = process.argv.slice(2)
  if (!action || action === "--help") {
    process.stdout.write(usage)
  } else if (action === "run") {
    const { values } = parseArgs({ args, options })
    const folder = await runArm({
      arm: values.arm,
      out: values.out,
      briefIds: values.brief?.split(","),
      runs: values.runs === undefined ? undefined : Number(values.runs),
      modelKeyEnv: values["model-key-env"],
      model: values.model,
      effort: values.effort,
      timeout: values["timeout-ms"] === undefined ? undefined : Number(values["timeout-ms"]),
      noBuild: values["no-build"],
    })
    process.stdout.write(`Saved ${folder}\n`)
  } else if (action === "score") {
    const { values, positionals } = parseArgs({ args, options: { out: options.out }, allowPositionals: true })
    if (positionals.length !== 1) throw new Error("Give score one arm folder")
    const folder = path.resolve(positionals[0])
    const out = path.resolve(values.out ?? folder)
    mkdirSync(out, { recursive: true })
    process.stdout.write(writeScore(folder, out))
  } else if (action === "pairs") {
    const { values, positionals } = parseArgs({ args, options: { out: options.out }, allowPositionals: true })
    if (positionals.length !== 2 || !values.out) throw new Error("Give pairs two arm folders and --out")
    blindPairs(...positionals.map((each) => path.resolve(each)), path.resolve(values.out))
  } else if (action === "tally") {
    const { values, positionals } = parseArgs({
      args,
      options: { out: options.out, titles: { type: "string" } },
      allowPositionals: true,
    })
    if (positionals.length !== 2) throw new Error("Give tally a key JSON file and a preference verdict JSON file")
    const report = `${JSON.stringify(tallyFiles(...positionals, values.titles), null, 2)}\n`
    if (values.out) writeFileSync(values.out, report)
    process.stdout.write(report)
  } else {
    throw new Error(usage)
  }
} catch (error) {
  process.stderr.write(`${error.message}\n`)
  process.exitCode = 1
}
