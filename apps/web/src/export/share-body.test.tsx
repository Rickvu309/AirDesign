import * as doom from "@airdesign/doom"
import { createRef } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { openedAs } from "@/lib/testing/opened-as"
import { sampleDeck } from "@/samples/sample-slides"
import { ShareBody } from "./share-body"
import { shareSamples } from "./share-samples"
import { quietShareActions } from "./share-state"

it.each([
  { name: "a deck", size: { w: 1920, h: 1080 }, picture: [112, 63] },
  { name: "a 4:3 deck", size: { w: 1440, h: 1080 }, picture: [112, 84] },
  { name: "a Story", size: { w: 1080, h: 1920, product: "page" }, picture: [47, 84] },
  { name: "an A4 page", size: { w: 1414, h: 2000, product: "page" }, picture: [59, 83] },
  { name: "a Square", size: { w: 1080, h: 1080, product: "page" }, picture: [84, 84] },
] as const)("lists $name in Community at its own shape", ({ size, picture }) => {
  const { theme } = doom.deckOf(sampleDeck.doom)
  const file = doom.doomFromTree({ theme, size, slides: [{ children: [] }] })
  const markup = renderToStaticMarkup(
    openedAs(
      size.h < size.w ? "deck" : "page",
      <ShareBody
        share={shareSamples.templateCommunity}
        actions={quietShareActions}
        view={file.doom}
        firstSlide={file.slides[0]!}
        primaryButton={createRef()}
        canMakeTemplate={false}
        onMakingStep={() => undefined}
        onClose={() => undefined}
      />,
    ),
  )
  const [frame, width, height] =
    /style="width:(\d+)px"><div[^>]*><div data-doom-slide=""[^>]*?width:([\d.]+)px;height:([\d.]+)px/
      .exec(markup)
      ?.slice(1)
      .map((length) => Math.round(Number(length))) ?? []
  expect([width, height]).toEqual(picture)
  expect(frame).toBe(width)
})
