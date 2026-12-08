import { configScopes, importsOf, relatedTestsOf } from "./related-tests.mjs"
import { same } from "../../scripts/same.mjs"

const sources = {
  "vitest.config.mts": [
    'import { a } from "./scripts/seed.mjs"',
    'const alias = path.join(import.meta.dirname, "packages/deck/src/index.ts")',
    'export default { test: { setupFiles: ["scripts/setup.mjs"], projects: [',
    '  { test: { name: "web", setupFiles: ["scripts/web-setup.mjs"] } },',
    '  { test: { name: "deck" } },',
    "] } }",
  ].join("\n"),
  "scripts/web-setup.mjs": 'import "../apps/web/src/view.tsx"\n',
  "scripts/seed.mjs": "export const a = 1\n",
  "scripts/setup.mjs": 'import "./clean.mjs"\n',
  "scripts/clean.mjs": "export {}\n",
  "packages/deck/src/index.ts": 'export * from "./deck.js"\n',
  "packages/deck/src/deck.ts": 'import data from "./data.json"\nexport const deck = data\n',
  "packages/deck/src/data.json": "{}\n",
  "packages/deck/src/testing/index.ts": "export const fixture = 1\n",
  "packages/deck/src/deck.test.ts": 'import { deck } from "./index.js"\n',
  "packages/deck/src/fixture.test.ts": 'import { fixture } from "@airdesign/deck/testing"\n',
  "apps/web/src/view.tsx": 'import { deck } from "@airdesign/deck"\nexport const view = deck\n',
  "apps/web/src/lazy.ts": 'export const load = () => import("@/view")\n',
  "apps/web/src/lazy.test.ts": 'import { load } from "./lazy"\n',
  "apps/web/src/parts.test.ts": 'const parts = import.meta.glob("./parts/*.ts?raw")\n',
  "apps/web/src/parts/one.ts": "export const one = 1\n",
  "apps/web/src/alone.test.ts": "export {}\n",
  "apps/web/src/__snapshots__/alone.test.ts.snap": "",
}
const files = Object.keys(sources)
const graph = importsOf("/repo", files, (file) => sources[file])
const tests = files.filter((file) => file.endsWith(".test.ts"))
const scopes = configScopes(sources["vitest.config.mts"], new Set(files))
const projects = {
  web: tests.filter((test) => test.startsWith("apps/web/")),
  deck: tests.filter((test) => test.startsWith("packages/")),
}
const related = (changed) => relatedTestsOf({ changed, tests, graph, scopes, projects })

same("the config names its setup files by project", scopes, [
  { project: undefined, file: "scripts/setup.mjs" },
  { project: "web", file: "scripts/web-setup.mjs" },
])

same("a json reached by a project's setup file runs that project", related(["packages/deck/src/data.json"]), [
  "packages/deck/src/deck.test.ts",
  ...projects.web,
])
same(
  "a json a test reaches through an index",
  relatedTestsOf({ changed: ["packages/deck/src/data.json"], tests, graph }),
  ["packages/deck/src/deck.test.ts", "apps/web/src/lazy.test.ts"],
)
same("a package subpath and its tests", related(["packages/deck/src/testing/index.ts"]), [
  "packages/deck/src/fixture.test.ts",
])
same("a glob import", related(["apps/web/src/parts/one.ts"]), ["apps/web/src/parts.test.ts"])
same("a changed test is its own", related(["apps/web/src/alone.test.ts"]), ["apps/web/src/alone.test.ts"])
same("a snapshot names its test", related(["apps/web/src/__snapshots__/alone.test.ts.snap"]), [
  "apps/web/src/alone.test.ts",
])
same("a file nothing reads", related(["README.md"]), [])
same("a setup file runs every test", related(["scripts/clean.mjs"]), tests)
same("a config import runs every test", related(["scripts/seed.mjs"]), tests)
same("a package.json runs every test", related(["packages/deck/package.json"]), tests)
