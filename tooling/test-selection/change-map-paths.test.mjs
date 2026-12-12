import fs from "node:fs"
import path from "node:path"
import { changeMap, ciParts, readChangeGraph } from "./change-map.mjs"
import { same } from "../shared/same.mjs"

const root = path.resolve(import.meta.dirname, "../..")
const graph = readChangeGraph(root)
const held = (changed) => {
  for (const file of changed) same(`${file} is a file in the repo`, fs.existsSync(path.join(root, file)), true)
  return changeMap(changed, graph)
}

const on = (result) => ciParts.filter((part) => result.parts[part])
const hosted = "tests/browser/hosted-front.spec.ts"
const ordinary = "tests/browser/hosted-aira.spec.ts"
same("a production-only spec keeps source checks without an empty browser job", on(held([hosted])), ["source"])
same("a mixed change selects only the runnable browser spec", held([hosted, ordinary]).browserSpecs, [ordinary])
same(
  "a web copy edit does not reach API tests through a path to the repo root",
  held(["apps/web/src/copy/agent-runs-copy.ts"]).unitTests.includes("apps/api/"),
  false,
)
same(
  "an API edit does not reach web tests through a path to the repo root",
  held(["apps/api/src/front.ts"]).unitTests.includes("apps/web/"),
  false,
)
same(
  "the PDF tests still run for fonts loaded through their helper",
  held(["apps/api/fonts/Geist[wght].ttf"]).unitTests.includes("packages/pdf/src/text.test.ts"),
  true,
)
same(
  "the API test that reads the web headers still runs when they change",
  held(["apps/web/public/_headers"]).unitTests.includes("apps/api/src/front.test.ts"),
  true,
)
