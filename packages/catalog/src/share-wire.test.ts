import * as doom from "@airdesign/doom"
import { beforeEach, describe, expect, it, vi } from "vitest"
import { guestRoutes, presentRoutes, templateRoutes } from "./share-wire.js"

const reads = vi.hoisted(() => ({ count: 0 }))

vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return {
    ...real,
    readFold: (raw: unknown) => {
      reads.count += 1
      return real.readFold(raw)
    },
  }
})

const fold = doom.foldToJson(doom.emptyDoom)

const answers = [
  ["present mode", presentRoutes.fold.result, { name: "Pitch", rev: 1 }],
  ["the guest link", guestRoutes.fold.result, { name: "Pitch", rev: 1, owner: null, role: "can-view" }],
  ["a template preview", templateRoutes.preview.result, { template: "t1", rev: 1 }],
  ["a published template", templateRoutes.published.result, { template: "t1", rev: 1 }],
] as const

beforeEach(() => {
  reads.count = 0
})

describe("a shown deck's answer reads its fold once, at the boundary", () => {
  it.each(answers)("%s hands back the read deck", (_, result, rest) => {
    const answer = result({ ok: true, ...rest, fold })
    expect(reads.count).toBe(1)
    expect(answer.ok && answer.fold).toEqual(doom.emptyDoom)
  })

  it.each(answers)("%s refuses a fold that does not read", (_, result, rest) => {
    expect(result({ ok: true, ...rest, fold: { rev: 1, nodes: "broken" } })).toEqual({
      ok: false,
      refusal: "payload",
    })
  })
})
