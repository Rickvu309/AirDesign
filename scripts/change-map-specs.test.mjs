import path from "node:path"
import { fileURLToPath } from "node:url"
import { changeMap, readChangeGraph } from "./change-map.mjs"
import { unreplayed } from "./spec-replays.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const same = (name, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${name}\n${JSON.stringify(actual)}\n${JSON.stringify(expected)}`)
  }
}

const toy = {
  packages: [
    { name: "@airdesign/doom", dir: "packages/doom", deps: [] },
    { name: "@airdesign/api", dir: "apps/api", deps: ["@airdesign/doom"] },
  ],
  imports: {},
  journeyNames: [],
}

const covered = {
  ...toy,
  specCovers: {
    doom: { files: ["packages/doom/src/apply-edit.ts"], replays: ["tests/doom-replay.test.ts"] },
    owner: { files: ["apps/api/src/server.ts"], replays: ["apps/api/src/owner-replay.test.ts"] },
  },
}
same(
  "a change to code a spec covers runs model-check for that spec alone, and its replay",
  [
    changeMap(["packages/doom/src/apply-edit.ts"], covered).parts["model-check"],
    changeMap(["packages/doom/src/apply-edit.ts"], covered).modelSpecs,
    changeMap(["apps/api/src/server.ts"], covered).modelSpecs,
    changeMap(["apps/api/src/server.ts"], covered).unitTests.includes("apps/api/"),
  ],
  [true, ["doom"], ["owner"], true],
)
same(
  "a change to code no spec covers runs no model check",
  [
    changeMap(["packages/doom/src/slide.ts"], covered).parts["model-check"],
    changeMap(["packages/doom/src/slide.ts"], covered).modelSpecs,
  ],
  [false, []],
)
same(
  "a spec file runs that spec, and a file outside a covered spec folder runs every spec",
  [changeMap(["specs/owner/Owner.tla"], covered).modelSpecs, changeMap(["specs/run/Run.tla"], covered).modelSpecs],
  [["owner"], "all"],
)
const graph = readChangeGraph(root)
same(
  "every file a spec in the repo covers selects that spec and its replay",
  Object.entries(graph.specCovers).filter(
    ([spec, cover]) =>
      cover.files.length === 0 ||
      !cover.files.every((file) => {
        const result = changeMap([file], graph)
        return result.modelSpecs.includes(spec) && result.parts["model-check"]
      }),
  ),
  [],
)
same(
  "every spec with covered code has a replay the map knows, or a listed reason it has none",
  Object.entries(graph.specCovers)
    .filter(([spec, cover]) => cover.replays.length === 0 && !(spec in unreplayed))
    .map(([spec]) => spec),
  [],
)
