import { same } from "../land/land-harness.mjs"
import { readCounts, verdictFault, verdictRecheckNeeded } from "./verdict-guard.mjs"

const pin = {
  sha: "8ffacf32c",
  subject: "Polish the map pin",
  files: ["packages/taste/files/variables/by-part/map-pin.json"],
}
const editor = { sha: "e05168b79", subject: "Keep the editor Saving", files: ["apps/web/src/editor/save-status.ts"] }
const block = [
  "packages/taste/src/blocks/explain/edge-network/block.ts",
  "packages/taste/files/verdicts/edge-network.json",
]

same(
  "a taste pull request meeting a main that changed taste parts is rechecked",
  verdictRecheckNeeded({ changed: block, moved: [editor, pin] }),
  true,
)
same(
  "a pull request that touches no taste file is not",
  verdictRecheckNeeded({ changed: ["apps/web/src/a.ts"], moved: [pin] }),
  false,
)
same(
  "a taste pull request is not rechecked when main gained no taste change",
  verdictRecheckNeeded({ changed: block, moved: [editor] }),
  false,
)
same("nor when main gained nothing", verdictRecheckNeeded({ changed: block, moved: [] }), false)
same(
  "a folder that only starts like taste does not count",
  verdictRecheckNeeded({ changed: ["packages/taste-notes/a.md"], moved: [pin] }),
  false,
)

const refused = verdictFault({ failing: 96, ceiling: 0 })
same("the refusal names the failing count", refused.startsWith("96 failing verdict pairs (ceiling 0)"), true)
same(
  "it says what main did and what to do",
  refused.includes(
    "main changed taste parts after CI; rebase, re-render with `node tooling/judge/judge-blocks.mjs drawings`, re-judge or bind the part size through partBindings",
  ),
  true,
)
same("it points to the test file", refused.endsWith("packages/taste/src/verdict-ceiling.test.ts"), true)
same(
  "it still refuses when the count did not finish",
  verdictFault({}).startsWith("failing verdict pairs (the count did not finish)"),
  true,
)
same("the counts file is read", readCounts('{"failing":96,"provisional":0,"ceiling":0}'), { failing: 96, ceiling: 0 })
same("a missing or broken counts file reads as no count", [readCounts(""), readCounts("{}")], [{}, {}])
console.log("verdict-guard tests passed")
