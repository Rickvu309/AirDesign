import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { parse } from "yaml"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
const workflow = (name) => parse(fs.readFileSync(path.join(root, ".github/workflows", name), "utf8"))
const proof = workflow("block-proof.yml")
const steps = proof.jobs["block-proof"].steps

same(
  "the block proof runs only on a push to main, so a pull request still shows its 20 checks",
  [Object.keys(proof.on), proof.on.push.branches],
  [["push"], ["main"]],
)
const waitsOn = (name) => workflow(name).on.workflow_run?.workflows ?? []
same(
  "deploy waits on ci alone and the production journey on deploy alone, never on the block proof",
  [
    waitsOn("deploy.yml"),
    waitsOn("production-journey.yml"),
    waitsOn("red-main-revert.yml"),
    waitsOn("ci-failure-report.yml"),
  ],
  [["ci"], ["deploy"], ["ci"], ["ci"]],
)
same(
  "ci neither runs nor names the block proof, so deploy cannot wait on it through ci",
  fs.readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8").includes("block-proof"),
  false,
)

same(
  "the checkout keeps no token in git's settings, so the code a push brings cannot borrow the issue token",
  steps[0].with["persist-credentials"],
  false,
)

const run = steps.find((step) => step.id === "proof")
same(
  "the proof proves every block against its own commit, with every outside connection refused",
  [run.run.includes("prove --block all --base HEAD"), run.env.NODE_OPTIONS.endsWith("/tooling/ci/offline.mjs")],
  [true, true],
)
const judge = steps.find((step) => (step.run ?? "").includes("block-proof-red.mjs red"))
const close = steps.find((step) => (step.run ?? "").includes("block-proof-red.mjs green"))
same(
  "a red proof goes to the bot's judge and a green one closes its issue",
  [judge?.if, close?.if, proof.permissions.issues],
  ["failure() && steps.proof.outcome == 'failure'", "success() && steps.proof.outcome == 'success'", "write"],
)

const refused = spawnSync(
  process.execPath,
  [
    "--import",
    path.join(root, "tooling/ci/offline.mjs"),
    "--input-type=module",
    "-e",
    'await fetch("https://fonts.example.invalid/a.woff2").catch(() => {})',
  ],
  { encoding: "utf8" },
)
same(
  "a proof that reaches an outside host fails and names the host, even when the code swallows the error",
  [refused.status, refused.stderr.includes("A test reached fonts.example.invalid:443")],
  [1, true],
)
