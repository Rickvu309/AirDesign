import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"

export const code = /\.(ts|tsx|mts|mjs|js)$/
const scanned = [
  /^apps\/(web|api|site)\/(src|worker|scripts)\//,
  /^apps\/web\/vite\.config\.ts$/,
  /^packages\/[^/]+\/(src|scripts)\//,
  /^packages\/[^/]+\/[^/]+\.mjs$/,
  /^tests\//,
  /^scripts\//,
  /^tooling\//,
  /^[^/]+\.(config\.)?m?[jt]s$/,
  /^vitest\.config\.mts$/,
  /^\.agents\/skills\//,
]
const sourceReadingTests = ["apps/web/src/editor/color-parity.test.ts", "tests/spec-replay.test.ts"]

const shapesReads = [
  /(^|\/)pack\.yml$/,
  /^specs\/[^/]+\/covers\.json$/,
  /(^|\/)package\.json$/,
  /^apps\/[^/]+\/[^/]+\.html$/,
  /\.rule\.md$/,
]

export const readsChange = (changed) =>
  changed.some(
    (file) =>
      file === "tooling/source-checks/dead/kept.json" ||
      shapesReads.some((pattern) => pattern.test(file)) ||
      (code.test(file) && scanned.some((pattern) => pattern.test(file))),
  )

export const git = (root, args) =>
  execFileSync("git", args, { cwd: root, encoding: "utf8" }).split("\n").filter(Boolean)

export const scannedFiles = (root) =>
  git(root, ["ls-files", "--cached", "--others", "--exclude-standard"]).filter(
    (file) =>
      code.test(file) &&
      !file.includes("node_modules") &&
      !file.includes("/dist/") &&
      scanned.some((pattern) => pattern.test(file)) &&
      fs.existsSync(path.join(root, file)),
  )

export const ruleTestsOf = (root) => {
  const tests = new Set(sourceReadingTests)
  for (const rule of git(root, ["ls-files", "*.rule.md"]))
    for (const extension of [".test.ts", ".test.tsx"]) {
      const test = rule.replace(/\.rule\.md$/, extension)
      if (fs.existsSync(path.join(root, test))) tests.add(test)
    }
  return tests
}

export const pageScriptsOf = (root) =>
  new Set(
    git(root, ["ls-files", "--cached", "--others", "--exclude-standard", "apps/*/*.html"]).flatMap((page) =>
      [...fs.readFileSync(path.join(root, page), "utf8").matchAll(/<script[^>]*\ssrc="\/([^"]+)"/g)].map(
        ([, source]) => `${path.dirname(page)}/${source}`,
      ),
    ),
  )

export const roles = (ruleTests, pageScripts = new Set()) => {
  const isTest = (file) =>
    !file.startsWith("tests/browser/") &&
    !ruleTests.has(file) &&
    (/\.(test|spec)\.[a-z]+$/.test(file) || file.includes("/testing/"))
  const isProduct = (file) =>
    !isTest(file) &&
    (file.startsWith("apps/") || file.startsWith("packages/")) &&
    !/\/scripts\//.test(file) &&
    !/^packages\/[^/]+\/[^/]+\.mjs$/.test(file)
  const isRoot = (file) =>
    !isTest(file) &&
    (!isProduct(file) ||
      ruleTests.has(file) ||
      pageScripts.has(file) ||
      file.endsWith("-screens.tsx") ||
      file.startsWith("apps/web/worker/") ||
      file === "apps/web/vite.config.ts" ||
      file.startsWith("apps/site/") ||
      /^apps\/api\/src\/[^/]+\.ts$/.test(file))
  return { isTest, isProduct, isRoot }
}
