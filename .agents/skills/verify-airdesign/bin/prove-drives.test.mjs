import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { worktreeFiles } from "../../../../tooling/shared/git-files.mjs"
import { states as repoStates } from "../look/states.mjs"
import { driveGraph, journeyStep, statesReached } from "./prove-drives.mjs"
import { proofPlan } from "./prove-plan.mjs"

const skill = ".agents/skills/verify-airdesign/"
const copy = "apps/web/src/copy/"

const sources = {
  [`${copy}deck-view-copy.ts`]: 'import { shortcutCopy } from "./shortcut-copy.ts"',
  [`${copy}shortcut-copy.ts`]: "",
  [`${copy}aira-copy.ts`]: "",
  [`${copy}picture-copy.ts`]: "",
  [`${skill}bin/product-copy.mjs`]: [
    'export const { airaCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/aira-copy.ts")',
    "export const { deckViewCopy, words: viewWords } = createRequire(import.meta.url)(",
    '  "../../../../apps/web/src/copy/deck-view-copy.ts",',
    ")",
    'export const readPicture = () => createRequire(import.meta.url)("../../../../apps/web/src/copy/picture-copy.ts")',
  ].join("\n"),
  [`${skill}bin/chat-navigation.mjs`]:
    'const { deckViewCopy } = createRequire(import.meta.url)("../../../../apps/web/src/copy/deck-view-copy.ts")',
  [`${skill}journeys/chat-deck-view.mjs`]: 'import { next } from "../bin/chat-navigation.mjs"',
  [`${skill}journeys/mobile-deck-view.mjs`]: 'import { viewWords as words } from "../bin/product-copy.mjs"',
  [`${skill}journeys/aira-panel.mjs`]: 'import { airaCopy } from "../bin/product-copy.mjs"',
  [`${skill}journeys/picture.mjs`]: 'import { readPicture } from "../bin/product-copy.mjs"',
  [`${skill}journeys/outside-hosts.mjs`]: "",
  [`${skill}journeys/parts/streamed.mjs`]: "",
  [`${skill}look/states/deck-view-chat-dark.mjs`]: 'import { chat } from "./deck-view.mjs"',
  [`${skill}look/states/deck-view.mjs`]: "",
  [`${skill}look/states/aira-start.mjs`]: 'import { airaCopy } from "../../bin/product-copy.mjs"',
  "tests/journeys/journeys.spec.ts": "",
}

const states = [
  { name: "deck-view-chat-dark", design: null, journey: "chat-deck-view" },
  { name: "deck-view", design: null, journey: "outside-hosts" },
  { name: "aira-start", design: null },
]

const drives = driveGraph({ files: Object.keys(sources), states, read: (file) => sources[file] })
const journeys = (...changed) => journeyStep(changed, drives)?.journeys
const every = ["aira-panel", "chat-deck-view", "mobile-deck-view", "outside-hosts", "picture"]

describe("journeyStep", () => {
  it("plans an edited journey alone", () => {
    expect(journeys(`${skill}journeys/outside-hosts.mjs`)).toEqual(["outside-hosts"])
  })

  it("plans a journey nobody edited when the words its helper reads changed", () => {
    expect(journeys(`${copy}deck-view-copy.ts`)).toContain("chat-deck-view")
    expect(journeys(`${copy}shortcut-copy.ts`)).toContain("chat-deck-view")
  })

  it("follows changed words through product-copy.mjs only to the journeys that import those words", () => {
    expect(journeys(`${copy}aira-copy.ts`)).toEqual(["aira-panel", "picture"])
    expect(journeys(`${copy}deck-view-copy.ts`)).toEqual(["chat-deck-view", "mobile-deck-view", "picture"])
  })

  it("plans every journey that imports product-copy.mjs when that file itself changed", () => {
    expect(journeys(`${skill}bin/product-copy.mjs`)).toEqual(["aira-panel", "mobile-deck-view", "picture"])
  })

  it("plans every journey when the way journeys run changed", () => {
    expect(journeys("tests/journeys/journeys.spec.ts")).toEqual(every)
    expect(journeys("playwright.journeys.config.mts")).toEqual(every)
  })

  it("plans none for a deleted journey, a part no journey imports or other code", () => {
    expect(journeys(`${skill}journeys/gone.mjs`)).toBeUndefined()
    expect(journeys(`${skill}journeys/parts/streamed.mjs`)).toBeUndefined()
    expect(journeys("apps/web/src/editor/editor.tsx", "tests/journeys/journey-seconds.json")).toBeUndefined()
  })
})

it("says which changed file brought the journeys in, not every changed file", () => {
  const changed = [`${skill}bin/prove.mjs`, `${skill}journeys/parts/streamed.mjs`, `${copy}aira-copy.ts`]
  expect(journeyStep(changed, drives).because).toBe(`${copy}aira-copy.ts changed`)
})

describe("statesReached", () => {
  it("reaches a state with no design screen through the journey it is taken from", () => {
    expect(statesReached([`${copy}deck-view-copy.ts`], drives)).toEqual(["deck-view-chat-dark"])
    expect(statesReached([`${skill}journeys/chat-deck-view.mjs`], drives)).toEqual(["deck-view-chat-dark"])
  })

  it("puts the state in the look step, though the change touches no design area", () => {
    const { steps } = proofPlan({ changed: [`${skill}bin/chat-navigation.mjs`], states, drives })
    expect(steps.find(({ kind }) => kind === "look")?.states).toEqual(["deck-view-chat-dark"])
    expect(steps.find(({ kind }) => kind === "journeys")?.journeys).toEqual(["chat-deck-view"])
  })
})

it("graphs this repo so the chat states and journey follow the words they read", () => {
  const repo = path.resolve(import.meta.dirname, "../../../..")
  const real = driveGraph({
    files: worktreeFiles(repo),
    states: repoStates,
    read: (file) => readFileSync(path.join(repo, file), "utf8"),
  })
  const changed = [`${copy}deck-view-copy.ts`]
  expect(journeyStep(changed, real).journeys).toEqual(
    expect.arrayContaining(["chat-deck-view", "mobile-deck-view", "deck-view"]),
  )
  expect(statesReached(changed, real).filter((name) => name.startsWith("deck-view-chat-"))).toHaveLength(5)
})
