import { readFileSync } from "node:fs"
import { expect, it } from "vitest"

import { envExample, settings } from "./settings-table.js"

const example = readFileSync(new URL("../../../../.env.example", import.meta.url), "utf8")

it("keeps .env.example equal to the settings it is generated from (pnpm regen --only env-example)", () => {
  expect(example).toBe(envExample())
})

it("names every setting once in .env.example", () => {
  for (const { name } of settings) expect(example.match(new RegExp(`^(# )?${name}=`, "gm"))).toHaveLength(1)
})
