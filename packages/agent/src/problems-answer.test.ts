import { type DeckId, catalog, projectTools } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { layoutOf } from "./problems-answer.js"
import { readOf, scriptOf, scriptOfEach } from "./testing/change-script.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>

const titled = () =>
  doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        name: "Title",
        children: [
          {
            type: "shape",
            name: "Title",
            props: {
              role: "title",
              box: { x: 160, y: 380, w: 1600, h: 160, rotation: 0, flipH: false, flipV: false },
              text: doom.textFromMarkdown("Revenue by region", "title"),
            },
          },
        ],
      },
    ],
  }).doom

const estimate = doom.measureWith({})
const measured = (missing: readonly string[] = []) => ({
  measure: estimate,
  missing: new Map([[testTheme.fonts.body, new Set(missing)]]),
})

let agents = 0
function agent(measure: DeckHost["measure"] = async () => measured()) {
  const host = { ...memoryDecks(titled), measure }
  const own = String((agents += 1))
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  return (op: string, args: unknown) => {
    session.once = `agent${own}call${String((calls += 1))}`
    return callTool(names[op] ?? op, args, session, host)
  }
}

type Found = { readonly code: string; readonly node: string; readonly with?: string; readonly note: string }

describe("layout problems in the answers, measured by the host with the deck's fonts and no open tab", () => {
  it("lands an edit that covers the title's words and names the overlap on the slide it touched", async () => {
    const call = agent()
    const { deck, rev, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const title = String((await readOf(call, deck)).fields.layers)
      .split("\n")[1]!
      .trim()
      .split(" ")[0]!
    const box = { x: 160, y: 400, w: 400, h: 100 }
    const landed = await call("execute", {
      deck,
      script: scriptOf([{ op: "insert", kind: "shape", parent: slides[0], box, fill: "accent2" }]),
    })
    expect(landed.ok).toBe(true)
    const answer = landed.fields as { rev: number; note: string; result: string; problems: Found[] }
    expect(answer.rev).toBe(rev + 1)
    expect(answer.problems).toMatchObject([{ code: "overlap", node: title }])
    expect(answer.problems[0]!.note).toContain(answer.result)
    expect(answer.note).toContain("fix it unless you or the person meant it")
  })

  it("reads each layer at the size it paints and lists the problems of the slides it read", async () => {
    const call = agent()
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    await call("execute", {
      deck,
      script: scriptOf([{ op: "insert", kind: "shape", parent: slides[0], box: { x: 1800, y: 900, w: 300, h: 100 } }]),
    })
    const read = (await readOf(call, deck)).fields as { layers: string; problems: Found[] }
    const title = estimate(doom.textFromMarkdown("Revenue by region", "title"), testTheme, 1600).h
    expect(read.layers.split("\n")[1]).toContain(`1600x${String(Number(title.toFixed(1)))}`)
    expect(read.problems.map(({ code }) => code)).toEqual(["off-slide"])
  })

  it("reports a corner attachment in both the edit and the slide read", async () => {
    const call = agent()
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      slides: string[]
    }
    const slid = slides[0]
    const landed = await call("execute", {
      deck,
      script: `
        const s = ${JSON.stringify(slid)}
        const start = insert({ parent: s, kind: "frame", name: "Client", box: { x: 100, y: 600, w: 100, h: 100 }, fill: "background2" })
        const end = insert({ parent: s, kind: "frame", name: "Service", box: { x: 500, y: 600, w: 100, h: 100 }, fill: "background2" })
        insert({ parent: s, kind: "line", name: "Request", from: { layer: start, side: "right", along: 1 }, to: { layer: end, side: "left" }, arrow: true })
      `,
    })
    expect(landed.ok).toBe(true)
    expect(landed.fields.problems).toEqual([
      { code: "line-corner", node: landed.fields.result, note: expect.stringContaining("Client") },
    ])
    expect(String(landed.fields.note)).not.toContain("Layout clear")
    expect((await readOf(call, deck, { target: slid })).fields.problems).toEqual(landed.fields.problems)
  })

  it("says the layout is clear when the slides it touched paint with nothing off, so the agent need not guess", async () => {
    const call = agent()
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const landed = await call("execute", {
      deck,
      script: scriptOf([{ op: "insert", kind: "shape", parent: slides[0], box: { x: 160, y: 700, w: 400, h: 100 } }]),
    })
    expect(landed.fields.problems).toEqual([])
    expect(String(landed.fields.note)).toContain(
      "Layout clear: no overflow, overlap, line crossings, off-slide or small text.",
    )
  })

  const unchecked = async (measure: DeckHost["measure"]) => {
    const call = agent(measure)
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const landed = await call("execute", {
      deck,
      script: scriptOf([{ op: "insert", kind: "shape", parent: slides[0], box: { x: 160, y: 700, w: 400, h: 100 } }]),
    })
    expect(landed.ok).toBe(true)
    expect(landed.fields.problems).toEqual([])
    return String(landed.fields.note)
  }

  it("lands the edit and says why the layout went unchecked: fonts, time or a fault", async () => {
    expect(await unchecked(async () => "fonts")).toContain(
      "The layout went unchecked: the deck's fonts could not be read",
    )
    expect(await unchecked(async () => "time")).toContain("the fonts took too long to load")
    expect(await unchecked(async () => measured())).toContain("Layout clear")
    expect(
      await unchecked(async () => ({
        measure: () => {
          throw new Error("measure broke")
        },
        missing: new Map(),
      })),
    ).toContain("The layout went unchecked: it could not be worked out")
  })

  it("names only the texts whose letters the fonts lack, and still checks the rest of the slide", async () => {
    const call = agent(async () => measured(["🚀"]))
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const landed = await call("execute", {
      deck,
      script: scriptOfEach([
        { op: "insert", kind: "text", parent: slides[0], text: "Launch 🚀", box: { x: 160, y: 700, w: 600, h: 60 } },
        { op: "insert", kind: "shape", parent: slides[0], box: { x: 1850, y: 900, w: 200, h: 100 } },
      ]),
    })
    const answer = landed.fields as { note: string; result: string[]; problems: Found[] }
    expect(answer.problems).toMatchObject([{ code: "off-slide", node: answer.result[1] }])
    expect(answer.note).toContain(
      `${answer.result[0]!} has a character the deck's fonts lack, so its overflow and overlap are unknown. Check it by eye, or change the font or the character.`,
    )
    expect(answer.note).not.toContain("Layout clear")
  })

  it("lists at most ten problems and says how many more the call holds", async () => {
    const call = agent()
    const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
      deck: string
      rev: number
      slides: string[]
    }
    const off = Array.from({ length: 12 }, (_, at) => ({
      op: "insert",
      kind: "shape",
      parent: slides[0],
      box: { x: 1850, y: at * 80, w: 200, h: 60 },
    }))
    const landed = await call("execute", { deck, script: scriptOf(off) })
    const answer = landed.fields as { note: string; problems: Found[] }
    expect(answer.problems).toHaveLength(10)
    expect(answer.problems[0]).toEqual({ code: "off-slide", node: expect.any(String), note: expect.any(String) })
    expect(answer.note).toContain("2 more are not listed")
  })
})

describe("the layout call never fails a landed edit", () => {
  it("answers a fault when working out the touched slides throws", async () => {
    const host = { ...memoryDecks(titled), measure: async () => measured() }
    const laid = await layoutOf(host, "deck" as DeckId, titled(), () => {
      throw new Error("touched broke")
    })
    expect(laid).toEqual({ problems: [], layout: "fault" })
  })
})

describe("the note on texts the fonts cannot measure", () => {
  const texts = (count: number) =>
    Array.from({ length: count }, (_, at) => ({ op: "insert", kind: "text", text: `Launch ${String(at)} 🚀` }))

  it("names every text up to five, then counts the rest, in the right number", async () => {
    const note = async (count: number) => {
      const call = agent(async () => measured(["🚀"]))
      const { deck, slides } = (await call("execute", { script: "createDeck()" })).fields as {
        deck: string
        rev: number
        slides: string[]
      }
      const changes = texts(count).map((change) => ({ ...change, parent: slides[0] }))
      const landed = await call("execute", { deck, script: scriptOfEach(changes) })
      return { note: String(landed.fields.note), ids: landed.fields.result as string[] }
    }
    const two = await note(2)
    expect(two.note).toContain(
      `${two.ids[0]!} and ${two.ids[1]!} have characters the deck's fonts lack, so their overflow and overlap are unknown. Check them by eye, or change the font or the characters.`,
    )
    const seven = await note(7)
    expect(seven.note).toContain(`${seven.ids.slice(0, 5).join(", ")} and 2 more have characters`)
  })
})

describe("slide checks kept between reads", () => {
  const box = (x: number) => ({ x, y: 100, w: 2400, h: 200, rotation: 0, flipH: false, flipV: false })
  const twoSlides = () =>
    doom.doomFromTree({
      theme: testTheme,
      slides: [1, 2].map((at) => ({
        name: `Slide ${String(at)}`,
        children: [
          {
            type: "shape" as const,
            name: `Wide ${String(at)}`,
            props: { box: box(0), text: doom.textFromMarkdown("Off the edge", "body") },
          },
        ],
      })),
    })
  const counted = () => {
    let measures = 0
    const host = {
      measure: async () => {
        measures += 1
        return measured()
      },
    } as unknown as DeckHost
    return { host, measures: () => measures }
  }

  it("measures and lays out an unchanged slide once, and answers the same again", async () => {
    const grown = twoSlides()
    const { host, measures } = counted()
    const deck = "kept-once" as DeckId
    const first = await layoutOf(host, deck, grown.doom, () => grown.slides)
    const again = await layoutOf(host, deck, grown.doom, () => grown.slides)
    expect(measures()).toBe(1)
    expect(again).toEqual(first)
    expect(first.problems.length).toBeGreaterThan(0)
  })

  it("lays out again only the slide an edit changed, and agrees with a cold check", async () => {
    const grown = twoSlides()
    const { host, measures } = counted()
    const deck = "kept-edit" as DeckId
    await layoutOf(host, deck, grown.doom, () => grown.slides)
    const moved = grown.doom.children.get(grown.slides[0]!)![0]!
    const after = doom.applyEdit(grown.doom, {
      once: "move",
      author: { kind: "person", id: "tab" },
      writes: [{ node: moved, prop: "box", value: box(100) }],
      rev: doom.rev(grown.doom.rev + 1),
    } as never) as doom.Doom
    const kept = await layoutOf(host, deck, after, () => grown.slides)
    expect(measures()).toBe(2)
    expect(kept).toEqual(await layoutOf(counted().host, "kept-cold" as DeckId, after, () => grown.slides))
  })
})

describe("slide checks and connectors that reach another slide", () => {
  it("checks a slide again when the shape its connector holds moves on another slide", async () => {
    const spot = (x: number, y: number) => ({ x, y, w: 100, h: 50, rotation: 0, flipH: false, flipV: false })
    const grown = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            { type: "shape", name: "t", props: { box: spot(300, 300) } },
            {
              type: "shape",
              name: "l",
              props: (ids: Readonly<Record<string, doom.NodeId>>) => ({
                geometry: {
                  kind: "line" as const,
                  start: { node: ids.t!, site: "r" as const },
                  end: { x: 10, y: 10 },
                  route: "straight" as const,
                  arrows: ["none", "none"] as const,
                },
              }),
            },
          ],
        },
        { children: [] },
      ],
    })
    const host = { measure: async () => measured() } as unknown as DeckHost
    const [first, second] = grown.slides
    const step = (fold: doom.Doom, once: string, writes: readonly unknown[]) =>
      doom.applyEdit(fold, {
        once,
        author: { kind: "person", id: "tab" },
        writes,
        rev: doom.rev(fold.rev + 1),
      } as never) as doom.Doom
    const across = step(grown.doom, "across", [
      { node: grown.ids.t!, prop: "parent", value: { id: second!, at: doom.orderKeyBetween(null, null) } },
    ])
    const deck = "reaching" as DeckId
    await layoutOf(host, deck, across, () => [first!])
    const moved = step(across, "far", [{ node: grown.ids.t!, prop: "box", value: spot(5000, 5000) }])
    const again = await layoutOf(host, deck, moved, () => [first!])
    expect(again).toEqual(await layoutOf(host, "reaching-cold" as DeckId, moved, () => [first!]))
    expect(again.problems.map(({ code }) => code)).toContain("off-slide")
  })
})
