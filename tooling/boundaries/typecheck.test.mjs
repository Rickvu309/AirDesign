import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { worktreeFiles } from "../shared/git-files.mjs"
import { leftOut, looserThanBase, typecheckProjects } from "./typecheck.mjs"
import { same } from "../shared/same.mjs"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-typecheck-"))
execFileSync("git", ["init", "-q"], { cwd: root })
const tracked = []
const write = (file, content) => {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
  fs.writeFileSync(path.join(root, file), typeof content === "string" ? content : JSON.stringify(content))
  tracked.push(file)
}
const without = (file) => {
  fs.rmSync(path.join(root, file))
  tracked.splice(tracked.indexOf(file), 1)
}

try {
  write("pnpm-workspace.yaml", "packages:\n  - apps/*\n  - packages/*\n")
  write("tsconfig.base.json", { compilerOptions: { strict: true } })
  write("tsconfig.json", { extends: "./tsconfig.base.json", include: ["tests"] })
  write("tests/journey.test.ts", "export {}\n")
  write("packages/alpha/tsconfig.json", { extends: "../../tsconfig.base.json", compilerOptions: { composite: true } })
  write("packages/alpha/src/index.ts", "export {}\n")
  write("apps/web/tsconfig.json", { files: [], references: [{ path: "./tsconfig.app.json" }] })
  write("apps/web/tsconfig.app.json", { compilerOptions: { noEmit: true }, include: ["src"] })
  write("apps/web/src/main.tsx", "export {}\n")
  write("apps/site/tsconfig.json", { compilerOptions: { noEmit: true } })
  write("apps/site/src/page.ts", "export {}\n")
  write("tooling/boundary-fixtures/deep-import/tsconfig.json", { files: ["import-private.ts"] })
  write("tooling/boundary-fixtures/deep-import/import-private.ts", 'import "@fixture/alpha/src/index.js"\n')
  write("tooling/boundary-fixtures/deep-import/expect.json", { code: "TS2307" })

  same(
    "the root project and every project under apps and packages, composite or not, sorted",
    typecheckProjects(root),
    [".", "./apps/site", "./apps/web", "./packages/alpha"],
  )
  same(
    "every tsconfig and every TypeScript file is reached, through references and extends, except a fixture that must fail",
    leftOut(root, tracked),
    [],
  )

  write("apps/web/tsconfig.worker.json", { compilerOptions: { noEmit: true }, include: ["worker"] })
  write("apps/web/worker/forward.ts", "export {}\n")
  same("a tsconfig no reference reaches is left out, and so is its code", leftOut(root, tracked), [
    "apps/web/tsconfig.worker.json is a project pnpm typecheck never builds.",
    "apps/web/worker/forward.ts is in no project pnpm typecheck builds.",
  ])
  without("apps/web/tsconfig.worker.json")
  without("apps/web/worker/forward.ts")

  write("playwright.config.ts", "export {}\n")
  same("a file outside every project's include is left out", leftOut(root, tracked), [
    "playwright.config.ts is in no project pnpm typecheck builds.",
  ])
  without("playwright.config.ts")

  write("tooling/checker/tsconfig.json", { files: ["check.ts"] })
  write("tooling/checker/check.ts", "export {}\n")
  same("a tooling project is built like a package", typecheckProjects(root).includes("./tooling/checker"), true)
  same("so its tsconfig and files are reached", leftOut(root, tracked), [])

  const loose = (file, off) =>
    `${file} builds with ${off} off, which tsconfig.base.json turns on. Add "extends": "../../tsconfig.base.json" and remove the override, then fix the errors it shows.`
  same(
    "a project that does not extend the base builds without its flags, and is named with the fix",
    looserThanBase(root),
    [
      loose("apps/site/tsconfig.json", "strict"),
      loose("apps/web/tsconfig.app.json", "strict"),
      loose("tooling/checker/tsconfig.json", "strict"),
    ],
  )
  write("apps/site/tsconfig.json", { extends: "../../tsconfig.base.json", compilerOptions: { noEmit: true } })
  write("apps/web/tsconfig.app.json", {
    extends: "../../tsconfig.base.json",
    compilerOptions: { noEmit: true },
    include: ["src"],
  })
  write("tooling/checker/tsconfig.json", { extends: "../../tsconfig.base.json", files: ["check.ts"] })
  same("every project that builds files extends the base, so the base reaches them all", looserThanBase(root), [])
  write("apps/web/tsconfig.app.json", {
    extends: "../../tsconfig.base.json",
    compilerOptions: { noEmit: true, strict: false },
    include: ["src"],
  })
  same("a project that extends the base but turns a flag off is named", looserThanBase(root), [
    loose("apps/web/tsconfig.app.json", "strict"),
  ])
  write("apps/web/tsconfig.app.json", {
    extends: "../../tsconfig.base.json",
    compilerOptions: { noEmit: true, strictNullChecks: false },
    include: ["src"],
  })
  same("a project that keeps strict but turns off a flag strict sets is named", looserThanBase(root), [
    loose("apps/web/tsconfig.app.json", "strictNullChecks"),
  ])

  const repo = path.resolve(import.meta.dirname, "..", "..")
  same("in the repo, pnpm typecheck reaches every tsconfig and TypeScript file", leftOut(repo, worktreeFiles(repo)), [])
  same("in the repo, every project builds with every flag the base turns on", looserThanBase(repo), [])
} finally {
  fs.rmSync(root, { recursive: true, force: true })
}
