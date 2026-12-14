import { expect, it } from "vitest"

import { settingNames } from "./families/backdrops/index.js"
import { buildNames } from "./families/manga/index.js"
import { guides } from "./index.js"

const markdown = guides().find((each) => each.name === "manga")?.markdown ?? ""
const step = (word: string) => markdown.split("\n").find((line) => line.includes(`**${word}**`)) ?? ""
const script = /```[a-z]*\n([\s\S]*?)```/.exec(markdown)?.[1] ?? ""

it("names every backdrop setting where the agent places one", () => {
  const named = step("Place")
  for (const name of settingNames.filter((each) => each !== "none"))
    expect(named, name).toMatch(new RegExp(`\\b${name}\\b`))
})

it("names every build where the agent casts a person", () => {
  for (const name of buildNames) expect(step("Cast"), name).toMatch(new RegExp(`\\b${name}\\b`))
})

it("sends the agent to shapes before it draws an object, animal or machine by hand", () => {
  expect(step("Place")).toContain("shapes({query})")
  expect(step("Place")).toMatch(/by hand/)
})

it("casts an elderly person holding a prop in the page to adapt", () => {
  expect(script).toMatch(/build: "elderly"/)
  expect(script).toMatch(/holding: \{ (right|left): "[a-z-]+" \}/)
})
