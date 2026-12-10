import path from "node:path"
import { fileURLToPath } from "node:url"
import { expect, it } from "vitest"
import { boundFile, regexBound, writeVariable } from "../tooling/regex-bound/regex-bound.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

it("reads text in linear time: no product pattern backtracks exponentially, and none the API reaches backtracks polynomially unless held", async () => {
  const found = await regexBound(root)
  if (found.live.length > 0)
    console.info(
      `${found.live.length} new patterns were checked live; cache them with ${writeVariable}=1 pnpm test:unit tests/regex-bound.test.ts, which rewrites ${boundFile}`,
    )
  expect(found.faults).toEqual([])
}, 300_000)
