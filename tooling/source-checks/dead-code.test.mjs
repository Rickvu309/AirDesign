import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { deadCode, deadCopy } from "./dead-code.mjs"
import { ceiling, findings, keptFile, report } from "./dead/report.mjs"
import { same } from "../shared/same.mjs"

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "dead-code-"))
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  fs.writeFileSync(path.join(repo, file), text)
}

write("apps/web/index.html", `<body><script type="module" src="/src/main.tsx"></script></body>\n`)
write(
  "apps/web/src/main.tsx",
  `import { used } from "@airdesign/shapes"\nimport { marks } from "@airdesign/shapes/marks"\nimport { words } from "./copy/words.ts"\nused()\nmarks()\nwords.dotted\n`,
)
write(
  "packages/shapes/src/index.ts",
  `export { used, unused } from "./used.ts"\nexport { onlyTested } from "./only-tested.ts"\n`,
)
write("packages/shapes/src/used.ts", `export const used = () => 1\nexport const unused = () => 2\n`)
write("packages/shapes/src/only-tested.ts", `export const onlyTested = () => 3\n`)
write(
  "packages/shapes/src/only-tested.test.ts",
  `import { onlyTested } from "./only-tested.ts"\nexport const checked = () => onlyTested()\n`,
)
write("packages/shapes/src/testing/art.ts", `export const art = () => 8\n`)
write("packages/shapes/src/art-use.test.ts", `import { art } from "./testing/art.ts"\nart()\n`)
write("packages/shapes/src/board/testing/more-art.ts", `export const moreArt = () => 9\n`)
write("packages/shapes/src/more-art-use.test.ts", `import { moreArt } from "./board/testing/more-art.ts"\nmoreArt()\n`)
write("packages/shapes/src/lazy.ts", `export const lazy = () => 4\n`)
write("packages/shapes/src/lazy.test.ts", `const { lazy } = await import("./lazy.ts")\nlazy()\n`)
write("scripts/runner.mjs", `import { checked } from "../packages/shapes/src/only-tested.test.ts"\nchecked()\n`)
write("apps/api/src/server.ts", `import { migrate } from "./platform/migrate.ts"\nmigrate()\n`)
write("apps/api/src/platform/migrate.ts", `export const migrate = () => new URL("./migrations/", import.meta.url)\n`)
write("apps/api/src/platform/migrations/0001-start.ts", `export const up = "create table decks ()"\n`)
write(
  "apps/web/src/copy/words.ts",
  `export const requiredWords = "Required"\nexport const words = { dotted: "Open", planted: "Unused" }\n`,
)
write(
  ".agents/skills/look/bin/copy.mjs",
  `import { createRequire } from "node:module"\nexport const { words } = createRequire(import.meta.url)("../../../../apps/web/src/copy/words.ts")\n`,
)
write("apps/web/src/shown.ts", `export const shown = () => 5\n`)
write(".agents/skills/look/states/open.mjs", `import { shown } from "../../../../apps/web/src/shown.ts"\nshown()\n`)
write("packages/shapes/src/marks.ts", `export const marks = () => 10\n`)
write(
  "packages/shapes/package.json",
  `{ "name": "@airdesign/shapes", "exports": { ".": { "import": "./dist/index.js" }, "./marks": { "import": "./dist/marks.js" } } }\n`,
)
write("packages/shapes/src/export.ts", `export const exported = () => 6\nexport const unread = () => 7\n`)
write(
  "scripts/export-check.mjs",
  `import { packageBuild } from "./package-build.mjs"\nconst { exported } = await packageBuild(root, "@airdesign/shapes", "export.js")\nexported()\n`,
)
write("packages/shapes/src/connector.ts", `export const routed = () => 8\n`)
write("packages/shapes/src/shared.ts", `export const shared = () => 9\n`)
write(
  "packages/shapes/src/index.ts",
  `export { used, unused } from "./used.ts"\nexport { onlyTested } from "./only-tested.ts"\nexport { routed } from "./connector.ts"\nexport { shared } from "./shared.ts"\n`,
)
write(
  "scripts/planted.mjs",
  `const routed = (route, describe) => route\nrouted("text replaced")\nconst row = { routed: true }\n`,
)
write("scripts/use-shapes.mjs", `export const run = (shapes) => shapes.shared()\n`)
write(
  "scripts/load-shapes.mjs",
  `import { packageBuild } from "./package-build.mjs"\nconst shapes = await packageBuild(root, "@airdesign/shapes")\nshapes.used()\n`,
)
write("apps/web/src/copy/words.test.ts", `import { words } from "./words.ts"\nwords.planted\n`)
write("apps/site/src/sign-in-copy.ts", `export const siteCopy = { send: "Send", unused: "Unused" }\n`)
write(
  "apps/site/src/sign-in.astro",
  `---\nimport { siteCopy as words } from "./sign-in-copy"\n---\n<p>{words.send}</p>\n`,
)
write("apps/web/viewer.html", `<body><script type="module" src="/src/viewer-main.tsx"></script></body>\n`)
write("apps/web/src/viewer-main.tsx", `import { viewer } from "./viewer.ts"\nviewer()\n`)
write("apps/web/src/viewer.ts", `export const viewer = () => 11\n`)
write("apps/web/src/kinds.ts", `export type Opener = () => number\n`)
write(
  "apps/web/src/screen.ts",
  `import { type Opener } from "./kinds.ts"\nconst opener: Opener = () => 12\nfunction Opener() {\n  return opener()\n}\nexport const screen = () => Opener()\n`,
)
write("apps/web/worker/screen-use.ts", `import { screen } from "../src/screen.ts"\nscreen()\n`)
write(
  "apps/web/worker/forward.ts",
  `import { forwarded } from "../src/forwarded.ts"\nexport default { fetch: () => forwarded() }\n`,
)
write("apps/web/src/forwarded.ts", `export const forwarded = () => 13\n`)
write("apps/web/src/picked.ts", `export default function picked() {\n  return 14\n}\n`)
write(
  "apps/web/src/unpicked.ts",
  `const unpicked = { value: 15 }\nexport default unpicked\nexport const kept = () => 16\n`,
)
write(
  "apps/web/worker/pick.ts",
  `import picked from "../src/picked.ts"\nimport { kept } from "../src/unpicked.ts"\npicked()\nkept()\n`,
)
write(
  "apps/api/src/spawner.ts",
  `import { extname } from "node:path"\nimport { fileURLToPath } from "node:url"\nexport const child = new URL(\`./spawned-child\${extname(fileURLToPath(import.meta.url))}\`, import.meta.url)\n`,
)
write("apps/api/src/spawned-child.ts", `export const childWork = () => 17\n`)
write("packages/shapes/src/on-demand-list.ts", `export const onDemand = () => 18\n`)
write("apps/web/vite.config.ts", `export default { alias: path.join(dist, "on-demand-list.js") }\n`)
write("packages/shapes/src/everything.ts", `export const first = () => 19\nexport const second = () => 20\n`)
write(
  "apps/web/worker/everything-use.ts",
  `import * as everything from "../../../packages/shapes/src/everything.ts"\nObject.values(everything)\n`,
)
write(
  "packages/shapes/src/dynamic.ts",
  `export const picked = () => 21\nexport const leftover = () => 22\nexport const unusedHere = () => 23\n`,
)
write(
  "apps/web/worker/dynamic-use.ts",
  `const { picked } = await import("../../../packages/shapes/src/dynamic.ts")\npicked()\n`,
)
write(
  "packages/shapes/src/covered.ts",
  `export const coveredByModel = () => 24\nexport const aloneInFile = () => coveredByModel()\n`,
)
write(
  "specs/model/covers.json",
  `{ "covers": [{ "file": "packages/shapes/src/covered.ts", "names": ["coveredByModel"] }] }\n`,
)
write(
  "packages/shapes/src/inside.ts",
  `export const readInside = () => 25\nexport const wrapper = () => readInside()\n`,
)
write("apps/web/worker/inside-use.ts", `import { wrapper } from "../../../packages/shapes/src/inside.ts"\nwrapper()\n`)
write("packages/shapes/src/door.ts", `export const doorName = () => 26\nexport const viaDoor = () => doorName()\n`)
write("packages/shapes/pack.yml", `door:\n  index.ts:\n    door.ts: [doorName]\n`)
write("apps/web/worker/door-use.ts", `import { viaDoor } from "../../../packages/shapes/src/door.ts"\nviaDoor()\n`)
write(
  "apps/web/worker/covered-use.ts",
  `import { aloneInFile } from "../../../packages/shapes/src/covered.ts"\naloneInFile()\n`,
)
execFileSync("git", ["init", "-q"], { cwd: repo })

try {
  const dead = deadCode(repo)
  same("a copy key read only by a test is unused", deadCopy(repo), [
    { file: "apps/site/src/sign-in-copy.ts", key: "siteCopy.unused", line: 1 },
    { file: "apps/web/src/copy/words.ts", key: "words.planted", line: 2 },
  ])

  write(
    "apps/web/src/copy/words.ts",
    `export const words = { dotted: "Dotted", jsOnly: "JS only", nested: { bracketed: "Bracketed" }, whole: { one: "One", two: "Two" }, unused: "Unused" }`,
  )
  write(
    ".agents/skills/look/states/copy.mjs",
    `import { words as labels } from "../bin/copy.mjs"\nlabels.jsOnly\nlabels["nested"]?.["bracketed"]\nObject.values(labels.whole)\nlabels["removed"]\n`,
  )
  same("JavaScript reads through a copy loader are checked in both directions", deadCopy(repo), [
    { file: "apps/site/src/sign-in-copy.ts", key: "siteCopy.unused", line: 1 },
    { file: "apps/web/src/copy/words.ts", key: "words.unused", line: 1 },
    { file: ".agents/skills/look/states/copy.mjs", key: "words.removed", line: 5, missing: true },
  ])

  same(
    "a file only tests use is dead, even when a test loads it by path or a script imports that test",
    dead.deadFiles.map((each) => [each.file, each.tests]),
    [
      ["packages/shapes/src/connector.ts", []],
      ["packages/shapes/src/lazy.ts", ["packages/shapes/src/lazy.test.ts"]],
      ["packages/shapes/src/only-tested.ts", ["packages/shapes/src/only-tested.test.ts"]],
    ],
  )
  same(
    "a helper in a testing folder is test support, not a dead product file",
    dead.deadFiles.some((each) => each.file.includes("/testing/")),
    false,
  )
  same(
    "a declaration no root reaches is dead inside a live file",
    dead.deadUnits.map((each) => [each.file, each.names, each.line]),
    [
      ["apps/web/src/unpicked.ts", ["unpicked"], 1],
      ["apps/web/src/unpicked.ts", ["default"], 2],
      ["packages/shapes/src/dynamic.ts", ["leftover"], 2],
      ["packages/shapes/src/dynamic.ts", ["unusedHere"], 3],
      ["packages/shapes/src/export.ts", ["unread"], 2],
      ["packages/shapes/src/used.ts", ["unused"], 2],
    ],
  )
  same(
    "a migration its runner loads by folder is alive",
    dead.chainTo("apps/api/src/platform/migrations/0001-start.ts", "up"),
    [
      "apps/api/src/server.ts:line 2",
      "apps/api/src/platform/migrate.ts:migrate",
      "apps/api/src/platform/migrations/0001-start.ts:up",
    ],
  )
  same(
    "a skill that requires a copy file by path keeps it alive",
    dead.chainTo("apps/web/src/copy/words.ts", "requiredWords"),
    [".agents/skills/look/bin/copy.mjs:line 2", "apps/web/src/copy/words.ts:requiredWords"],
  )
  same("a skill's look state is a root", dead.chainTo("apps/web/src/shown.ts", "shown"), [
    ".agents/skills/look/states/open.mjs:line 2",
    "apps/web/src/shown.ts:shown",
  ])
  same(
    "a script that loads a package's build by name keeps each name it reads alive",
    [
      dead.chainTo("packages/shapes/src/export.ts", "exported"),
      dead.chainTo("packages/shapes/src/export.ts", "unread"),
    ],
    [["packages/shapes/src/export.ts:exported"], []],
  )
  same(
    "a routed local in another script does not keep an export of a package that script never loads",
    dead.chainTo("packages/shapes/src/connector.ts", "routed"),
    [],
  )
  same(
    "a subpath named in package.json exports is a real import",
    dead.chainTo("packages/shapes/src/marks.ts", "marks"),
    ["apps/web/src/main.tsx:line 5", "packages/shapes/src/marks.ts:marks"],
  )
  same(
    "a property read in another script keeps an export of a package some script loads",
    dead.chainTo("packages/shapes/src/shared.ts", "shared"),
    ["packages/shapes/src/shared.ts:shared"],
  )
  same(
    "that export's file is dead",
    dead.deadFiles.some((each) => each.file === "packages/shapes/src/connector.ts"),
    true,
  )
  same("a page's module script is a root", dead.chainTo("apps/web/src/viewer.ts", "viewer"), [
    "apps/web/src/viewer-main.tsx:line 2",
    "apps/web/src/viewer.ts:viewer",
  ])
  same(
    "a local value that shares its name with an imported type is reached by its own file",
    dead.chainTo("apps/web/src/screen.ts", "Opener").length > 0,
    true,
  )
  same("a root's default export keeps what it uses", dead.chainTo("apps/web/src/forwarded.ts", "forwarded"), [
    "apps/web/worker/forward.ts:default",
    "apps/web/src/forwarded.ts:forwarded",
  ])
  same("an imported default function is alive", dead.chainTo("apps/web/src/picked.ts", "picked").length > 0, true)
  same(
    "a default export no file imports is dead",
    dead.deadUnits.filter((each) => each.file === "apps/web/src/unpicked.ts").map((each) => each.names),
    [["unpicked"], ["default"]],
  )
  same("a dead declaration has no chain", dead.chainTo("packages/shapes/src/only-tested.ts", "onlyTested"), [])
  same(
    "a name the file does not declare has no answer",
    dead.chainTo("packages/shapes/src/used.ts", "missing"),
    undefined,
  )
  same(
    "an export only its own file reads is unused, unless a model covers it, a pack door names it or a root re-exports it",
    dead.unusedExports.map((each) => [each.file, each.names]),
    [["packages/shapes/src/inside.ts", ["readInside"]]],
  )
  same(
    "a dynamic import that names what it takes reaches only that",
    dead.deadUnits.filter((each) => each.file === "packages/shapes/src/dynamic.ts").map((each) => each.names),
    [["leftover"], ["unusedHere"]],
  )
  same(
    "a child process entry named by a template inside new URL is alive",
    dead.chainTo("apps/api/src/spawned-child.ts", "childWork").length > 0,
    true,
  )
  same(
    "a file a build script or config names by its kebab name is alive",
    dead.chainTo("packages/shapes/src/on-demand-list.ts", "onDemand"),
    ["packages/shapes/src/on-demand-list.ts:onDemand"],
  )
  same(
    "a namespace import used whole reads every export",
    dead.unusedExports.some((each) => each.file === "packages/shapes/src/everything.ts"),
    false,
  )
  const found = findings(dead)
  same(
    "each finding is keyed by file and name, and a dead file by its path",
    [...found.keys()],
    [
      "packages/shapes/src/connector.ts",
      "packages/shapes/src/lazy.ts",
      "packages/shapes/src/only-tested.ts",
      "apps/web/src/unpicked.ts#unpicked",
      `apps/web/src/unpicked.ts#${"default"}`,
      "packages/shapes/src/dynamic.ts#leftover",
      "packages/shapes/src/dynamic.ts#unusedHere",
      "packages/shapes/src/export.ts#unread",
      "packages/shapes/src/used.ts#unused",
      "packages/shapes/src/inside.ts#readInside",
    ],
  )
  const listed = Object.fromEntries([...found.keys()].map((key) => [key, "kept on purpose"]))
  same("a kept list that names every finding passes", ceiling(dead, listed), { fresh: [], stale: [], unexplained: [] })
  const { fresh, stale, unexplained } = ceiling(dead, {
    ...Object.fromEntries(Object.entries(listed).filter(([key]) => key !== "packages/shapes/src/inside.ts#readInside")),
    "packages/shapes/src/used.ts#used": "now read",
    "packages/shapes/src/export.ts#unread": " ",
  })
  same("a new unused export is named with its fix", fresh, [
    `packages/shapes/src/inside.ts:1 readInside is exported and no other file reads it. Remove the export keyword; if nothing in the file reads it either, remove it, or use it. If a later pull request will read it, add it in that pull request. To keep it on purpose, add this line to ${keptFile}: "packages/shapes/src/inside.ts#readInside": "<why it stays>",`,
  ])
  same("a listed name nothing reports is stale", stale, [
    `packages/shapes/src/used.ts#used is listed in ${keptFile} but nothing reports it now. Delete its line.`,
  ])
  same("a listed name with no reason is refused", unexplained, [
    `packages/shapes/src/export.ts#unread in ${keptFile} has no reason. Say why it stays.`,
  ])
  same(
    "the report ends with the counts",
    report(dead).split("\n").at(-1),
    "3 dead files, 6 dead declarations, 1 unused exports",
  )
  write(
    "packages/shapes/src/folder.test.ts",
    `import { readdirSync } from "node:fs"\nreaddirSync(new URL("./", import.meta.url))\n`,
  )
  const folderRead = deadCode(repo)
  same(
    "a test that lists its folder neither reads every export there nor becomes the reader of its dead files",
    [
      folderRead.unusedExports.map((each) => [each.file, each.names]),
      folderRead.deadFiles.map((each) => [each.file, each.tests]),
    ],
    [
      [["packages/shapes/src/inside.ts", ["readInside"]]],
      [
        ["packages/shapes/src/connector.ts", []],
        ["packages/shapes/src/lazy.ts", ["packages/shapes/src/lazy.test.ts"]],
        ["packages/shapes/src/only-tested.ts", ["packages/shapes/src/only-tested.test.ts"]],
      ],
    ],
  )
  write("packages/shapes/src/helped.ts", `export const helper = () => 27\nexport const helped = () => helper()\n`)
  write("apps/web/worker/helped-use.ts", `import { helped } from "../../../packages/shapes/src/helped.ts"\nhelped()\n`)
  write(
    "packages/shapes/src/stale-reader.ts",
    `import { helper } from "./helped.ts"\nexport const live = () => 28\nexport const staleReader = () => helper()\n`,
  )
  write("apps/web/worker/live-use.ts", `import { live } from "../../../packages/shapes/src/stale-reader.ts"\nlive()\n`)
  const helperFinding = "packages/shapes/src/helped.ts#helper"
  const readerKey = "packages/shapes/src/stale-reader.ts#staleReader"
  const cascade = findings(deadCode(repo))
  same(
    "an export read only by a dead declaration is named in the same run, so deleting what the run names leaves nothing new",
    [cascade.has(readerKey), cascade.has(helperFinding)],
    [true, true],
  )
  same(
    "a dead declaration kept on purpose still reads what it reads",
    findings(deadCode(repo, { kept: { [readerKey]: "kept on purpose" } })).has(helperFinding),
    false,
  )
  same(
    "each new finding names both fixes: delete it, or the exact line that keeps it",
    ceiling(deadCode(repo), {}).fresh.find((message) => message.startsWith("packages/shapes/src/helped.ts:1 helper")),
    `packages/shapes/src/helped.ts:1 helper is exported and no other file reads it. Remove the export keyword; if nothing in the file reads it either, remove it, or use it. If a later pull request will read it, add it in that pull request. To keep it on purpose, add this line to ${keptFile}: "${helperFinding}": "<why it stays>",`,
  )
} finally {
  fs.rmSync(repo, { recursive: true, force: true })
}
