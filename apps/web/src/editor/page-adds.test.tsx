import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage, createDoomDeck } from "@airdesign/live"
import { productFormats, style } from "@airdesign/taste"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { openedAs } from "@/lib/testing/opened-as"
import { type EditorClient, typingPreview } from "./deck-session/index"
import { SlideSidebar, type SlideStrip, useSlideStrip } from "./slide-list/index"

const { theme } = style("neutral")!

async function opened(size: doom.ProductSize) {
  const { edit } = doom.doomFromTree({ theme, size, slides: [{ children: [] }] })
  const answer = await createDoomDeck(memoryDoomRemote(edit), "pages", { client: "a", storage: memoryStorage() })
  if (!answer.ok) throw new Error(JSON.stringify(answer))
  return answer.deck
}

function stripOf(client: EditorClient): SlideStrip {
  let strip: SlideStrip | undefined
  function Probe() {
    const slides = doom.slidesOf(client.view()).map(({ id }) => id)
    strip = useSlideStrip({
      typing: typingPreview(),
      client,
      slides,
      current: slides[0],
      onCurrent: () => undefined,
      measure: null,
      thumbAt: () => () => undefined,
    })
    return null
  }
  renderToStaticMarkup(openedAs(doom.deckProduct(client.view()), <Probe />))
  return strip!
}

const layersOnEach = (view: doom.Doom) => doom.slidesOf(view).map(({ id }) => doom.childrenOf(view, id).length)

it.each(productFormats.page)("adds a blank page to a $name file, and undo takes it back", async ({ size }) => {
  const deck = await opened(size)
  const strip = stripOf(deck as unknown as EditorClient)
  strip.onAdd?.()
  expect(layersOnEach(deck.view())).toEqual([0, 0])
  strip.onAdd?.("title")
  expect(layersOnEach(deck.view())).toEqual([0, 0, 0])
  expect(deck.undo().ok).toBe(true)
  expect(deck.undo().ok).toBe(true)
  expect(layersOnEach(deck.view())).toEqual([0])
  expect(deck.redo().ok).toBe(true)
  expect(layersOnEach(deck.view())).toEqual([0, 0])
})

it("offers slide layouts in a deck, and one plain button in a page file", async () => {
  const shown = async (size: doom.ProductSize) => {
    const client = (await opened(size)) as unknown as EditorClient
    return renderToStaticMarkup(openedAs(size.product, <SlideSidebar title="Fair" strip={stripOf(client)} />))
  }
  const [deck, page] = [await shown(productFormats.deck[0]!.size), await shown(productFormats.page[0]!.size)]
  expect(deck).toContain("data-new-slide-layouts")
  expect(page).not.toContain("data-new-slide-layouts")
  expect(page.match(/New page/g)).toHaveLength(1)
})

it("still adds a titled slide to a deck", async () => {
  const deck = await opened(productFormats.deck[0]!.size)
  stripOf(deck as unknown as EditorClient).onAdd?.()
  expect(layersOnEach(deck.view())).toEqual([0, 1])
})
