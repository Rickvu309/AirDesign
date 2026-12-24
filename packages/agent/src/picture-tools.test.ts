import { catalog, projectTools, storedPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session, type Answer } from "./index.js"
import { readOf, scriptOf } from "./testing/change-script.js"
import { darkGround } from "./testing/brand-art.js"
import { memoryDecks } from "./testing/memory-decks.js"
import { testTheme } from "@airdesign/doom/testing"

const names = Object.fromEntries(projectTools(catalog).map((tool) => [tool.op, tool.name])) as Record<string, string>
const logo = "https://images.example.com/logo.png"
const stored = storedPicture("c".repeat(64))

function start(): doom.Doom {
  return doom.doomFromTree({
    theme: testTheme,
    slides: [
      { name: "One", children: [] },
      { name: "Two", children: [] },
    ],
  }).doom
}

function agent(overrides: (decks: ReturnType<typeof memoryDecks>) => Partial<DeckHost> = () => ({})) {
  const decks = memoryDecks(start)
  const host: DeckHost = { ...decks, ...overrides(decks) }
  let minted = 0
  const session: Session = { agent: "aira", mint: () => `m${String((minted += 1))}` }
  let calls = 0
  return {
    decks,
    call: async (op: string, args: unknown): Promise<Answer> => {
      session.once = `call${String((calls += 1))}`
      return callTool(names[op] ?? op, args, session, host)
    },
  }
}

async function deckOf(by: ReturnType<typeof agent>) {
  const made = await by.call("execute", { script: "createDeck()" })
  const answer = made.fields as { deck: string; rev: number; slides: string[] }
  return answer
}

const addPicture = (slide: string, image: string, more: Record<string, unknown> = {}) => ({
  op: "insert",
  kind: "picture",
  parent: slide,
  fill: { image },
  ...more,
})

describe("an image an agent names that is no address and no stored asset", () => {
  it("is refused, naming the change and why, and nothing lands", async () => {
    const by = agent()
    const made = await deckOf(by)
    const sent = await by.call("execute", {
      deck: made.deck,
      script: scriptOf([addPicture(made.slides[0]!, "logo.png")]),
    })
    expect(sent.ok).toBe(false)
    expect(sent.fields.note).toContain('Operation 1 (insert) at line 1: "logo.png" was not used because')
    expect(sent.fields.note).toContain("https address")
    const [{ rev }] = [await by.decks.open(made.deck as never)] as [{ rev: number }]
    expect(rev).toBe(made.rev)
  })

  it("is refused for a stored-looking hash the deck does not hold", async () => {
    const by = agent(() => ({
      images: async (_deck, wanted) => new Map(wanted.map((each) => [each, { ok: false, refusal: "absent" } as const])),
    }))
    const made = await deckOf(by)
    const sent = await by.call("execute", {
      deck: made.deck,
      script: scriptOf([addPicture(made.slides[0]!, stored)]),
    })
    expect(sent.ok).toBe(false)
    expect(sent.fields.note).toContain(
      `Operation 1 (insert) at line 1: "${stored}" was not used because this deck holds`,
    )
  })

  it("lands for a hash the deck holds", async () => {
    const by = agent(() => ({
      images: async (_deck, wanted) =>
        new Map(
          wanted.map((each) => [each, { ok: true, asset: storedPicture(each), width: 300, height: 200 } as const]),
        ),
    }))
    const made = await deckOf(by)
    const sent = await by.call("execute", {
      deck: made.deck,
      script: scriptOf([addPicture(made.slides[0]!, stored)]),
    })
    expect(sent.ok).toBe(true)
  })
})

describe("a picture an agent adds with no box", () => {
  it("is sized to its own shape, not stretched over the free area", async () => {
    const by = agent(() => ({
      images: async () => new Map([[logo, { ok: true, asset: stored, width: 4000, height: 1000 } as const]]),
    }))
    const made = await deckOf(by)
    const sent = await by.call("execute", {
      deck: made.deck,
      script: scriptOf([addPicture(made.slides[0]!, logo)]),
    })
    expect(sent.ok).toBe(true)
    const [{ fold }] = [await by.decks.open(made.deck as never)] as [{ fold: doom.Doom }]
    const added = sent.fields.result as doom.NodeId
    const box = (fold.nodes.get(added) as { box: { w: number; h: number } }).box
    expect(box.w / box.h).toBeCloseTo(4, 1)
  })
})

describe("a logo an agent places on a dark slide", () => {
  const placed = async (alpha: boolean) => {
    const by = agent(() => ({
      images: async () => new Map([[logo, { ok: true, asset: stored, width: 600, height: 200, alpha } as const]]),
    }))
    const dark = `variables({ colors: ${JSON.stringify(darkGround)} })`
    const made = (await by.call("execute", { script: "createDeck()" })).fields as {
      deck: string
      slides: string[]
    }
    expect((await by.call("execute", { deck: made.deck, script: dark })).ok).toBe(true)
    const sent = await by.call("execute", { deck: made.deck, script: scriptOf([addPicture(made.slides[0]!, logo)]) })
    expect(sent.ok).toBe(true)
    const [{ fold }] = [await by.decks.open(made.deck as never)] as [{ fold: doom.Doom }]
    return { by, deck: made.deck, fold, added: sent.fields.result as doom.NodeId }
  }

  it("comes in a light card when it has no see-through parts, and alone when it has", async () => {
    const opaque = await placed(false)
    expect(opaque.fold.nodes.get(opaque.added)?.type).toBe("frame")
    const [picture] = doom.childrenOf(opaque.fold, opaque.added)
    expect(doom.propOf(picture, "fills")).toMatchObject([{ kind: "image", asset: stored }])
    const clear = await placed(true)
    expect(clear.fold.nodes.get(clear.added)?.type).toBe("shape")
  })

  it("is recolored in a template colour and reads the recolor back", async () => {
    const { by, deck, added } = await placed(true)
    const sent = await by.call("execute", {
      deck,
      script: `update({ target: "${added}", recolor: "text2" })\nget({ target: "${added}" }).layers`,
    })
    expect(sent.ok).toBe(true)
    expect(sent.fields.result).toContain(`fill=image:${stored}/recolor(text2)`)
  })
})

describe("a photo an agent fills an area with", () => {
  const drawn = async (script: string) => {
    const by = agent(() => ({
      images: async () =>
        new Map([[logo, { ok: true, asset: stored, width: 2400, height: 1600, alpha: false } as const]]),
    }))
    const { deck, slides } = await deckOf(by)
    const sent = await by.call("execute", {
      deck,
      script: `const slide = "${slides[0]!}"\nconst image = "${logo}"\nconst box = { x: 0, y: 0, w: 900, h: 900 }\nvariables({ colors: ${JSON.stringify(darkGround)} })\n${script}`,
    })
    return { ok: sent.ok, note: sent.fields.note, result: sent.fields.result as Record<string, unknown> }
  }

  it("covers the box in one insert on a dark slide, and insert returns the picture", async () => {
    const { result } = await drawn(
      `const at = get({ target: insert({ parent: slide, kind: "picture", fill: { image }, fit: "fill", box }) })
      ;({ kind: at.kind, box: at.box, fill: at.nodes[0].fill })`,
    )
    expect(result).toEqual({ kind: "picture", box: { x: 0, y: 0, w: 900, h: 900 }, fill: `image:${stored}/fill` })
  })

  it.each(["fill", "tile"])(
    "takes fit %s inside an image fill on a shape, a frame, a slide and a stack",
    async (fit) => {
      const { result } = await drawn(
        `const fill = { image, fit: "${fit}" }
      const shape = insert({ parent: slide, kind: "shape", fill, box })
      const frame = insert({ parent: slide, kind: "frame", fill, box })
      const stack = insert({ parent: slide, kind: "shape", fill: [fill, { color: "text", opacity: 0.5 }], box })
      update({ target: slide, fill })
      const read = (target) => get({ target }).nodes[0].fill
      ;({ shape: read(shape), frame: read(frame), stack: read(stack), slide: get({ target: slide }).layers.split("\\n")[0] })`,
      )
      const image = `image:${stored}/${fit}`
      expect(result).toMatchObject({ shape: image, frame: image, stack: `${image},text@0.5` })
      expect(result.slide).toContain(`fill=${image}`)
    },
  )

  it("shows the whole picture when an image fill names no fit, and refuses a fit it does not know", async () => {
    const plain = await drawn(
      `const frame = insert({ parent: slide, kind: "frame", fill: { image }, box })
      const shown = insert({ parent: slide, kind: "frame", fill: { image, fit: "fit" }, box })
      ;({ plain: get({ target: frame }).nodes[0].fill, shown: get({ target: shown }).nodes[0].fill })`,
    )
    expect(plain.result).toEqual({ plain: `image:${stored}`, shown: `image:${stored}` })
    const refused = await drawn(`insert({ parent: slide, kind: "frame", fill: { image, fit: "cover" }, box })`)
    expect(refused.ok).toBe(false)
    expect(refused.note).toContain("fill, fit, tile")
  })
})

describe("screenshot in execute", () => {
  const shot = "/9j/AAAA"
  const shots = (slides: readonly string[]) => slides.map((slide) => `screenshot({ target: "${slide}" })`).join("\n")

  it("adds a screenshot of each slide that has a current one", async () => {
    const by = agent(() => ({
      screenshots: async (_deck, _fold, slides) => new Map(slides.map((slide) => [slide, shot])),
    }))
    const made = await deckOf(by)
    const read = await by.call("execute", { deck: made.deck, script: shots(made.slides) })
    expect(read.ok).toBe(true)
    expect(read.screenshots).toEqual([shot, shot])
  })

  it("says plainly which slides have no current screenshot yet", async () => {
    const by = agent(() => ({
      screenshots: async (_deck, _fold, slides) => new Map(slides.slice(0, 1).map((slide) => [slide, shot])),
    }))
    const made = await deckOf(by)
    const read = await by.call("execute", { deck: made.deck, script: shots(made.slides) })
    expect(read.screenshots).toEqual([shot])
    expect(read.fields.screenshots).toEqual([made.slides[0]])
    expect(read.fields.note).toContain(`No screenshot of ${made.slides[1]!} yet`)
    expect(read.fields.note).toContain("open AirDesign tab")
  })

  it("asks for no screenshot when the script takes none", async () => {
    let asked = 0
    const by = agent(() => ({
      screenshots: async () => {
        asked += 1
        return new Map()
      },
    }))
    const made = await deckOf(by)
    const read = await readOf(by.call, made.deck)
    expect(read.ok).toBe(true)
    expect(asked).toBe(0)
  })

  it("asks only for the slide named", async () => {
    let wanted: readonly string[] = []
    const by = agent(() => ({
      screenshots: async (_deck, _fold, slides) => {
        wanted = slides
        return new Map()
      },
    }))
    const made = await deckOf(by)
    await by.call("execute", { deck: made.deck, script: shots([made.slides[1]!]) })
    expect(wanted).toEqual([made.slides[1]])
  })
})
