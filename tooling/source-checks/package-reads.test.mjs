import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  buildPathFaults,
  packageExports,
  packageReadFaults,
  readFaults,
  shippedPackages,
  unshippedEntryFaults,
} from "./package-reads.mjs"
import { packageBuild } from "../shared/package-build.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const exportsOf = packageExports(root)

same(
  "replaying look/doom-deck.mjs before 59690055a names the build it reached into by path",
  buildPathFaults(
    ".agents/skills/verify-airdesign/look/doom-deck.mjs",
    "  const { orderKeyBetween } = await import(pathToFileURL(`${kit.repo}/packages/doom/dist/index.js`).href)",
  ).length,
  1,
)

same(
  "the same read through the loader names the package that no longer exports it, when the loader names the wrong package",
  readFaults(
    "look/doom-deck.mjs",
    'const { orderKeyBetween } = await packageBuild(kit.repo, "@airdesign/theme")',
    exportsOf,
  ),
  [
    "look/doom-deck.mjs:1: @airdesign/theme's src/index.ts does not export orderKeyBetween. Load the file that exports it now.",
  ],
)

same(
  "replaying bench/doom.mjs before 59690055a through the loader names the missing namespace",
  readFaults("bench/doom.mjs", 'const { doom } = await packageBuild(kit.repo, "@airdesign/theme")', exportsOf).length,
  1,
)

same(
  "a function read off a loaded package by name is checked too, as bench/doom-deck.mjs reads Doom",
  readFaults(
    "bench/doom-deck.mjs",
    'const doom = await packageBuild(kit.repo, "@airdesign/theme")\nconst fold = doom.readFold(json)\n',
    exportsOf,
  ),
  [
    "bench/doom-deck.mjs:2: @airdesign/theme's src/index.ts does not export readFold. Load the file that exports it now.",
  ],
)

same(
  "replaying serve.mjs before 69a81a8e0 through the loader names the api file the packs moved",
  readFaults(
    "serve.mjs",
    'const { startEmptyCluster } = await packageBuild(repo, "@airdesign/api", "postgres-setup.js")',
    exportsOf,
  ),
  [
    "serve.mjs:1: @airdesign/api's src/postgres-setup.ts does not exist. Load the file that holds startEmptyCluster now.",
  ],
)

same(
  "reads the packages export now pass",
  readFaults(
    "serve.mjs",
    'const { startEmptyCluster } = await packageBuild(repo, "@airdesign/api", "testing/postgres-setup.js")\nconst doom = await packageBuild(repo, "@airdesign/doom")\ndoom.readFold(json)\n',
    exportsOf,
  ),
  [],
)

same("a type export is not a runtime read", exportsOf("@airdesign/doom").has("NodeId"), false)

same(
  "no file outside the loader reaches into a build by its path or reads a name its package lacks",
  packageReadFaults(root),
  [],
)

const catalog = {
  folder: "packages/catalog",
  manifest: {
    name: "@airdesign/catalog",
    exports: {
      ".": { types: "./dist/index.d.ts", import: "./dist/index.js" },
      "./product-nouns": { types: "./dist/product-nouns.d.ts", default: "./src/product-nouns.ts" },
    },
  },
}
const unshipped = (source) => unshippedEntryFaults("packages/agent/src/operations/findings.ts", source, [catalog])

same(
  "replaying findings.ts at da76e7543 names the entry the self-host image leaves out",
  unshipped('import { fileWords } from "@airdesign/catalog/product-nouns"\n'),
  [
    "packages/agent/src/operations/findings.ts:1: @airdesign/catalog/product-nouns is ./src/product-nouns.ts, which the self-host image leaves out, so the server cannot load it. Import it from an entry that @airdesign/catalog builds into dist.",
  ],
)

same(
  "a re-export and an import() of that entry are named too",
  unshipped(
    'export { fileWords } from "@airdesign/catalog/product-nouns"\nawait import("@airdesign/catalog/product-nouns")\n',
  ).length,
  2,
)

same(
  "a type named inside a plain import or export still loads the file, so it is named",
  unshipped(
    'import { type Nouns } from "@airdesign/catalog/product-nouns"\nexport { type Words } from "@airdesign/catalog/product-nouns"\n',
  ).length,
  2,
)

same(
  "a built entry, and a type of an unbuilt one, pass",
  unshipped(
    'import { fileWords } from "@airdesign/catalog"\nimport type { Nouns } from "@airdesign/catalog/product-nouns"\n',
  ),
  [],
)

same(
  "the server ships the packages its packages need, and leaves out the web app",
  shippedPackages([
    { manifest: { name: "@airdesign/api", dependencies: { "@airdesign/agent": "workspace:*" } } },
    { manifest: { name: "@airdesign/agent", dependencies: { "@airdesign/catalog": "workspace:*" } } },
    catalog,
    { manifest: { name: "web", dependencies: { "@airdesign/live": "workspace:*" } } },
    { manifest: { name: "@airdesign/live" } },
  ]).map(({ manifest }) => manifest.name),
  ["@airdesign/api", "@airdesign/agent", "@airdesign/catalog"],
)

let refused
try {
  await packageBuild(root, "@airdesign/nothing")
} catch (error) {
  refused = error.message
}
same(
  "an unknown package name is refused by name",
  refused,
  "No package in apps or packages is named @airdesign/nothing.",
)

same(
  "a loader that builds the path by hand is rejected",
  buildPathFaults("scripts/check-deck.mjs", '  const entry = path.join(root, "packages", name, "dist/index.js")')
    .length,
  1,
)
