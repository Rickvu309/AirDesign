import * as doom from "@airdesign/doom"
import { createDoomDeck, memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { placementRules, productFormats, slideStartWrites, startRules, style } from "@airdesign/taste"
import { describe, expect, it } from "vitest"
import { titleOf, writeFirstSlide } from "./first-slide"

const { theme } = style("neutral")!

async function startedDeck(colors: doom.Theme["colors"] = theme.colors) {
  const size = productFormats.deck[0]!.size
  const { edit } = doom.doomFromTree({ theme: { ...theme, colors }, size, slides: [{ children: [] }] })
  const answer = await createDoomDeck(memoryDoomRemote(edit), "first", { client: "a", storage: memoryStorage() })
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  const { deck } = answer
  const slide = doom.slidesOf(deck.view())[0]!.id
  deck.push(
    slideStartWrites(deck.view(), slide, deck.mint, "title", placementRules, startRules, () => ({
      text: [],
      grid: [],
    })),
  )
  return { deck, slide }
}

const inkOn = (view: doom.Doom, slide: doom.NodeId) =>
  doom.descendantsOf(view, slide).map((layer) => ({
    words: doom.propOf(layer, "text")?.chars,
    color: JSON.stringify(doom.propOf(layer, "fills")),
  }))

describe("the first slide", () => {
  it("carries the topic and the person's name on a coloured cover", async () => {
    const { deck, slide } = await startedDeck()
    expect(writeFirstSlide(deck, { title: "Why cats run the internet", by: "Ada Halden" })).toBe(true)
    const said = inkOn(deck.view(), slide).map(({ words }) => words)
    expect(said).toEqual(["Why cats run the internet", "Ada Halden"])
    expect(JSON.stringify(doom.propOf(doom.slidesOf(deck.view())[0]!, "fills"))).toContain("accent1")
  })

  it("uses the dark text color for the cover when white words would not read on the accent", async () => {
    const { deck } = await startedDeck({ ...theme.colors, accent1: theme.colors.background })
    writeFirstSlide(deck, { title: "Sunny", by: "" })
    const cover = JSON.stringify(doom.propOf(doom.slidesOf(deck.view())[0]!, "fills"))
    expect(cover).not.toContain("accent1")
    expect(cover).toContain('"text"')
  })
})

describe("the title made from the person's words", () => {
  it("starts with a capital and has single spaces", () => {
    expect(titleOf("  why   cats\nrun the internet ")).toBe("Why cats run the internet")
    expect(titleOf("đi chợ")).toBe("Đi chợ")
  })

  it("ends a long topic at a whole word", () => {
    const words = "everything our very patient customers told us about waiting for slides this year"
    expect(titleOf(words)).toBe("Everything our very patient customers told us about waiting…")
  })
})
