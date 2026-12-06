import { describe } from "vitest"

import { registerCopiedBlocks } from "./testing/kit-copy.js"

describe("insert and update a block", () => {
  registerCopiedBlocks(4, 4)
})
