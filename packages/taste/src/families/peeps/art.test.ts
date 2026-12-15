import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"

import { peepChoices, peepNotice } from "./index.js"

const art = JSON.parse(readFileSync(new URL("./art.json", import.meta.url), "utf8")) as {
  readonly notice: { readonly art: string; readonly by: string; readonly licence: string; readonly source: string }
  readonly alias: Readonly<Record<string, Readonly<Record<string, string>>>>
  readonly hair: Readonly<Record<string, unknown>>
  readonly face: Readonly<Record<string, unknown>>
  readonly beard: Readonly<Record<string, unknown>>
  readonly accessory: Readonly<Record<string, unknown>>
  readonly pose: Readonly<
    Record<string, { readonly paths: readonly (readonly [string, string | readonly string[]])[] }>
  >
}

const pathLimit = 4000
const spanCap = 16

function spansOf(node: unknown, found: { lengths: number[]; counts: number[] } = { lengths: [], counts: [] }) {
  if (Array.isArray(node)) {
    const role = node[0]
    const body = node[1]
    if (
      (role === "s" || role === "c" || role === "h" || role === "i" || role === "p") &&
      (typeof body === "string" || Array.isArray(body))
    ) {
      const spans = typeof body === "string" ? [body] : body.filter((span) => typeof span === "string")
      found.counts.push(spans.length)
      for (const span of spans) if (typeof span === "string") found.lengths.push(span.length)
    }
    for (const each of node) spansOf(each, found)
    return found
  }
  if (typeof node === "object" && node !== null) for (const value of Object.values(node)) spansOf(value, found)
  return found
}

describe("peep art", () => {
  it("credits Open Peeps by Pablo Stanley", () => {
    expect(art.notice).toEqual({
      art: "Open Peeps",
      by: "Pablo Stanley",
      licence: "CC0-1.0",
      source: "peepstudio/public/peeps/atoms",
    })
    expect(peepNotice()).toEqual(art.notice)
  })

  it("keeps each stored span inside the path limit", () => {
    const found = spansOf(art)
    expect(found.lengths.some((length) => length > pathLimit)).toBe(false)
    expect(found.counts.some((count) => count > spanCap)).toBe(false)
    expect(found.lengths.length).toBeGreaterThan(0)
  })

  it("points aliases at a real part and leaves that part's own name alone", () => {
    const choices = peepChoices()
    expect(choices.alias.pose.bust).toBe("bust-tee")
    expect(choices.alias.pose.standing).toBe("stand-shirt")
    expect(choices.alias.pose.sitting).toBe("sit-mid")
    expect(choices.alias.hair["short-1"]).toBe("short")
    expect(choices.defaults).toMatchObject({
      pose: "bust-tee",
      face: "smile",
      hair: "short",
      beard: "none",
      accessory: "none",
    })
    for (const kind of ["hair", "face", "beard", "accessory", "pose"] as const) {
      const parts = art[kind]
      for (const [from, to] of Object.entries(choices.alias[kind])) {
        expect(Object.hasOwn(parts, from)).toBe(false)
        expect(Object.hasOwn(parts, to)).toBe(true)
      }
    }
  })
})
