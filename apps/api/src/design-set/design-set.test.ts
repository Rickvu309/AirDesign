import { describe, expect, it } from "vitest"

import { designImage } from "@airdesign/catalog"
import type { PinnedNet } from "../platform/pinned-net.js"
import { readImage } from "../platform/image-fetch.js"
import { designBytes, findDesigns } from "./design-set.js"
import { fitting } from "./fitting.js"

const hex = (digits: string) => `#${digits}`

const answering = (reply: (url: URL) => { readonly status: number; readonly body: string }, asked: string[] = []) =>
  ({
    resolve: async () => [{ address: "93.184.216.34", family: 4 }],
    get: async (url) => {
      asked.push(url.href)
      const { status, body } = reply(url)
      const bytes = new TextEncoder().encode(body)
      return {
        status,
        location: undefined,
        length: bytes.byteLength,
        body: (async function* () {
          yield bytes
        })(),
        cancel: () => {},
      }
    },
  }) satisfies PinnedNet

const textOf = async (...asked: Parameters<typeof designBytes>) => {
  const drawn = await designBytes(...asked)
  return drawn.ok ? new TextDecoder().decode(drawn.bytes) : drawn.refusal
}

const first = (kind: Parameters<typeof findDesigns>[0], query: string, colors?: readonly string[]) =>
  findDesigns(kind, query, 6, colors).map(({ item }) => item)

describe("design material is found by what it shows", () => {
  it.each([
    ["3d", "rocket launch", "rocket"],
    ["3d", "gold trophy", "trophy in gold"],
    ["illustration", "team working together", "employees working charts"],
    ["illustration", "person with laptop", "woman laptop chart"],
    ["shape", "sunburst", "spiral sunburst"],
    ["shape", "arrow hand drawn", "hand drawn arrow right"],
    ["shape", "speech bubble", "hand drawn cloud speech bubble"],
    ["pattern", "retro sunburst pattern", "Sunburst 1"],
    ["pattern", "art deco", "Art deco arches"],
    ["pattern", "circuit network", "Interlocked Hexagons 1"],
    ["pattern", "japanese waves", "Waves 20"],
    ["pattern", "polka dots", "Circles 2"],
    ["texture", "paper grain", "Paper 006"],
    ["texture", "crumpled paper", "Paper 003"],
  ] as const)("%s search for %s starts with %s", (kind, query, name) => {
    expect(first(kind, query)[0]?.alt).toBe(name)
  })

  it("answers nothing rather than something that shares no word", () => {
    expect(first("pattern", "quarterly report")).toEqual([])
    const boards = [
      { name: "wood", words: "" },
      { name: "plywood board", words: "wood", taken: 9 },
      { name: "old plywood board", words: "wood", taken: 90 },
    ]
    expect(fitting(boards, "wood").map(({ item }) => item.name)).toEqual(["wood", "old plywood board", "plywood board"])
    expect(fitting([{ name: "wood table", words: "" }], "of the")).toEqual([])
  })

  it("every design it can answer has a name the server reads back, a size and a file of its own", () => {
    const every = (["3d", "illustration", "shape", "pattern", "texture"] as const).flatMap((kind) =>
      ["person", "flower", "arrow", "line", "circle", "wood", "paper", "gold", "star", "frame"].flatMap((query) =>
        findDesigns(kind, query, 5_000).map(({ item }) => item),
      ),
    )
    expect(every.length).toBeGreaterThan(1_500)
    for (const { image, width, height, credit, page } of every) {
      expect(designImage(image), image).toBeDefined()
      expect(Math.min(width, height), image).toBeGreaterThan(0)
      expect(credit).not.toBe("")
      expect(page).toMatch(/^https:\/\//)
    }
  })
})

describe("design material takes the deck's colours", () => {
  it("draws a pattern on the first colour with the others as inks, and one colour alone still shows", async () => {
    const [waves] = first("pattern", "waves", [hex("0b1f3a"), hex("ff7a59")])
    expect(waves?.image).toBe("design:patterns/waves-1?0b1f3a-ff7a59")
    const tile = await textOf(waves!.image, "whole")
    expect(tile).toContain(`fill="${hex("0b1f3a")}"`)
    expect(tile).toContain(`stroke="${hex("ff7a59")}"`)
    expect(tile).not.toContain(hex("17bebb"))
    expect(await textOf("design:patterns/waves-1?ffffff", "whole")).toContain(hex("111111"))
    const read = await readImage(new TextEncoder().encode(tile), "person@example.com")
    expect(read).toMatchObject({ ok: true, width: waves!.width, height: waves!.height })
  })

  it("moves an illustration's own accent to the colour given, and leaves skin, ink and greys", async () => {
    const [team] = first("illustration", "team brainstorming", [hex("0f9d58"), hex("000000")])
    expect(team?.image).toBe("design:flowbite/group-brainstorming?0f9d58")
    const paths = ["2563EB", "C8D8FA", "FDBA8C", "111928"].map((digits) => `<path fill="${hex(digits)}"/>`)
    const svg = `<svg>${paths.join("")}</svg>`
    const drawn = await textOf(
      team!.image,
      "whole",
      answering(() => ({ status: 200, body: svg })),
    )
    expect(drawn).toContain(`fill="${hex("0f9d58")}"`)
    expect(drawn).not.toContain(hex("C8D8FA"))
    expect(drawn).toContain(hex("FDBA8C"))
    expect(drawn).toContain(hex("111928"))
  })

  it("leaves out colours a set can't take", () => {
    expect(first("illustration", "astronaut", [hex("0f9d58")])[0]?.image).toBe("design:transhumans/astro")
  })
})

describe("a design's file comes from where the set pins it", () => {
  it("asks the second address when the first refuses, and says so when both do", async () => {
    const asked: string[] = []
    const net = answering(
      ({ hostname }) => ({ status: hostname === "cdn.jsdelivr.net" ? 403 : 200, body: "png" }),
      asked,
    )
    expect(await textOf("design:fluent/rocket", "whole", net)).toBe("png")
    expect(asked.map((url) => new URL(url).hostname)).toEqual(["cdn.jsdelivr.net", "raw.githubusercontent.com"])
    expect(
      await textOf(
        "design:fluent/rocket",
        "whole",
        answering(() => ({ status: 404, body: "" })),
      ),
    ).toBe("status")
  })

  it("tells who it asked, and never follows a source to another host", async () => {
    const fetched: string[] = []
    const net: PinnedNet = answering(() => ({ status: 200, body: "png" }))
    const away: PinnedNet = {
      ...net,
      get: async (url, ...rest) => ({
        ...(await net.get(url, ...rest)),
        status: 302,
        location: "https://evil.example/x",
      }),
    }
    const told = await designBytes("design:dddoodle/arrow-1", "whole", away, (url) => {
      fetched.push(url)
    })
    expect(told).toEqual({ ok: false, refusal: "status" })
    expect(fetched.map((url) => new URL(url).hostname)).toEqual(["fffuel.co"])
  })

  it("asks nobody for a name it does not hold", async () => {
    const asked: string[] = []
    const net = answering(() => ({ status: 200, body: "" }), asked)
    for (const name of ["design:fluent/../secret", "design:fluent/no-such-thing", "design:toString/x", "design:x"])
      expect(await textOf(name, "whole", net)).toBe("unknown")
    expect(asked).toEqual([])
  })
})
