import { readFileSync } from "node:fs"
import { same } from "../shared/same.mjs"
import adapter, { goldFolder } from "./adapter.mjs"
import config from "../../skiair.config.mjs"

const starts = adapter
  .units()
  .filter(({ kind }) => kind === "start")
  .map(({ id }) => id)

same(
  "every block, part, kit piece and slide start is a unit",
  [...new Set(adapter.units().map(({ kind }) => kind))].sort(),
  ["block", "kit", "part", "start"],
)
same(
  "a block's samples are cases of each look",
  adapter.looks({ id: "block/bar" }).filter(({ id }) => id === "consulting.wide"),
  ["single", "grouped", "stacked", "100%"].map((sample) => ({ id: "consulting.wide", case: sample })),
)
same(
  "gold lives in one file per unit under the taste package, inside the config's gold globs",
  [adapter.goldPath({ id: "block/bar" }), config.gold],
  [`${goldFolder}/block/bar.gold.json`, [`${goldFolder}/**/*.gold.json`]],
)
same(
  "the gold names its unit",
  JSON.parse(readFileSync(new URL(`../../${goldFolder}/part/axis.gold.json`, import.meta.url), "utf8")).unit,
  "part/axis",
)
same(
  "a drawing carries the findings taste finds in it, so gold holds them",
  adapter.draw({ id: "part/tile" }, { id: "consulting.wide" }).findings.map(({ code, at }) => [code, at]),
  [
    ["overflow", "Long text#0: Sample Tile"],
    ["overflow", "Long text#1: Sample Tile"],
  ],
)
same("a change no drawing reads reaches no unit", adapter.reach(["apps/web/src/editing/pack.yml", "AGENTS.md"]), [])
same(
  "a test, a card or a gold file reaches no unit",
  adapter.reach([
    "packages/taste/src/blocks/plan/agenda/block.test.ts",
    "packages/doom/src/tests/edit-cost.test.ts",
    "packages/taste/files/cards/bar.json",
    `${goldFolder}/block/bar.gold.json`,
  ]),
  [],
)
same(
  "a block's own file reaches that block and the slide starts, which place blocks",
  adapter.reach(["packages/taste/src/blocks/plan/agenda/block.ts"]),
  ["block/agenda", ...starts].sort(),
)
same(
  "a block's definition file reaches that block and the slide starts, which place blocks",
  adapter.reach(["packages/taste/src/blocks/state/statement/block.json"]),
  ["block/statement", ...starts].sort(),
)
same("a kit piece reaches itself", adapter.reach(["packages/taste/files/procedures/kit/cloud-zone.json"]), [
  "kit/cloud-zone",
])
same(
  "a slide start's content reaches the slide starts",
  adapter.reach(["packages/taste/src/start-content.ts"]),
  starts.toSorted(),
)
const mangaBlocks = ["block/backdrop", "block/balloon", "block/character", "block/sound-effect", ...starts].sort()
same(
  "a manga source file reaches the blocks that draw it",
  adapter.reach(["packages/taste/src/families/manga/character.ts"]),
  mangaBlocks,
)
same(
  "a json file a drawing imports reaches the blocks that draw it",
  adapter.reach(["packages/taste/src/families/manga/art.json"]),
  mangaBlocks,
)
same(
  "a furniture file reaches the figure block that draws it",
  adapter.reach(["packages/taste/src/families/figures/furniture.json"]),
  ["block/figure", ...starts].sort(),
)
same(
  "a block reaches the parts whose sample draws that block",
  adapter.reach(["packages/taste/src/blocks/explain/bpmn-process/block.ts"]),
  ["block/bpmn-process", "part/bpmn-pool", "part/bpmn-symbol", ...starts].sort(),
)
same("the package door reaches no unit", adapter.reach(["packages/taste/src/index.ts"]), [])
same(
  "the parts door, which drawing calls through, reaches every unit",
  adapter.reach(["packages/taste/src/parts/kit-for.ts"]),
  undefined,
)
same(
  "Doom, this adapter, a style and the shared variables reach every unit",
  [
    adapter.reach(["packages/doom/src/index.ts"]),
    adapter.reach(["tooling/skiair/adapter.mjs"]),
    adapter.reach(["packages/taste/files/procedures/choose-style/styles/consulting.json"]),
    adapter.reach(["packages/taste/files/variables/core.json"]),
  ],
  [undefined, undefined, undefined, undefined],
)
console.log("skiair adapter tests passed")
