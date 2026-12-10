import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

const root = fs.mkdtempSync(path.join(os.tmpdir(), "lint-tree-"))
try {
  const git = (...args) => execFileSync("git", args, { cwd: root })
  const put = (file, source) => {
    const full = path.join(root, file)
    fs.mkdirSync(path.dirname(full), { recursive: true })
    fs.writeFileSync(full, source)
  }
  const plugin = "tooling/oxlint-plugin-airdesign"
  fs.mkdirSync(path.join(root, "tooling"))
  fs.mkdirSync(path.join(root, "tooling/shared"))
  fs.copyFileSync(
    path.resolve(import.meta.dirname, "../shared/git-files.mjs"),
    path.join(root, "tooling/shared/git-files.mjs"),
  )
  fs.cpSync(import.meta.dirname, path.join(root, plugin), { recursive: true })
  fs.symlinkSync(path.resolve(import.meta.dirname, "../../node_modules"), path.join(root, "node_modules"), "dir")
  git("init", "-q")
  put(".gitignore", "/node_modules/\n/tooling/\n")
  put("apps/site/.gitignore", ".astro/\n")
  for (const file of [
    "apps/site/src/plain.js",
    "packages/doom/src/model/limits.ts",
    "scripts/sample.mjs",
    "tests/sample.ts",
    "tooling/sample.js",
    "playwright.config.ts",
    "vitest.config.mts",
  ])
    put(file, "export const plain = true\n")
  const generated = "apps/site/.astro/.prerender/_astro/site-document.test.css"
  const source = "apps/site/src/document.css"
  const hex = "#" + "123456"
  const mix = "color-" + "mix("
  const color = `.example { color: ${hex}; background: ${mix}in srgb, red, blue); }\n`
  put(generated, color)
  const lint = () => spawnSync(process.execPath, [`${plugin}/lint-tree.js`], { cwd: root, encoding: "utf8" })
  const clean = lint()
  assert.equal(clean.status, 0, clean.stdout + clean.stderr)
  put(source, color)
  const rejectsSource = ({ status, stderr }) => {
    assert.equal(status, 1, stderr)
    assert.match(stderr, /apps\/site\/src\/document\.css:1: Use a theme token instead of a raw hex/)
    assert.match(stderr, /apps\/site\/src\/document\.css:1: Use a theme token instead of a raw color mix/)
    assert.ok(!stderr.includes(generated), stderr)
  }
  rejectsSource(lint())
  git("add", source)
  rejectsSource(lint())
  fs.rmSync(path.join(root, source))
  const floating = "packages/doom/src/model/refresh.ts"
  put(floating, "const load = async () => 1\nexport const refresh = () => {\n  load()\n}\n")
  const unawaited = lint()
  assert.equal(unawaited.status, 1, unawaited.stdout + unawaited.stderr)
  assert.match(unawaited.stdout + unawaited.stderr, /refresh\.ts.*no-floating-promises/)
  put(floating, "const load = async () => 1\nexport const refresh = () => {\n  void load()\n}\n")
  const marked = lint()
  assert.equal(marked.status, 0, marked.stdout + marked.stderr)
  const server = "apps/api/src/refresh.ts"
  put(server, "const load = async () => 1\nexport const refresh = () => {\n  void load()\n}\n")
  const voided = lint()
  assert.equal(voided.status, 1, voided.stdout + voided.stderr)
  assert.match(voided.stdout + voided.stderr, /apps\/api\/src\/refresh\.ts.*no-floating-promises.*\.catch/s)
  put(
    server,
    'const load = async () => 1\nexport const refresh = () => {\n  load().catch(() => process.stderr.write("api refresh failed\\n"))\n}\n',
  )
  const caught = lint()
  assert.equal(caught.status, 0, caught.stdout + caught.stderr)
  put(
    "packages/doom/src/model/kinds.ts",
    'type Kind = "a" | "b"\nexport const name = (kind: Kind) => {\n  switch (kind) {\n    case "a":\n      return 1\n  }\n  return 0\n}\n',
  )
  const missing = lint()
  assert.equal(missing.status, 1, missing.stdout + missing.stderr)
  assert.match(missing.stdout + missing.stderr, /kinds\.ts.*switch-exhaustiveness-check/)
} finally {
  fs.rmSync(root, { recursive: true, force: true })
}
