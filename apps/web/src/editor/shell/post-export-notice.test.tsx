import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import * as doom from "@airdesign/doom"
import { templateCopy } from "@/copy/template-copy"
import { sampleDeck } from "@/samples/sample-slides"
import { PostExportNotice } from "./post-export-notice"

type Size = NonNullable<Parameters<typeof doom.doomFromTree>[0]["size"]>

const html = (count: number, making = false, size: Size = { w: 1920, h: 1080 }) => {
  const { theme } = doom.deckOf(sampleDeck.doom)
  const file = doom.doomFromTree({ theme, size, slides: Array.from({ length: count }, () => ({ children: [] })) })
  return renderToStaticMarkup(
    <PostExportNotice
      view={file.doom}
      slides={file.slides}
      nudge={{
        headline: templateCopy.exportedNudgeHeadline,
        action: templateCopy.makeTemplate,
        busyAction: templateCopy.makingTemplate,
        busy: making,
        onAct: () => undefined,
      }}
      onDismiss={() => undefined}
    />,
  )
}

const pictures = (markup: string) =>
  [...markup.matchAll(/data-doom-slide=""[^>]*?width:([\d.]+)px;height:([\d.]+)px/g)].map((found) => [
    Number(found[1]),
    Math.round(Number(found[2])),
  ])

it("fans at most three of the exported slides", () => {
  expect(pictures(html(7))).toHaveLength(3)
  expect(pictures(html(1))).toHaveLength(1)
  expect(pictures(html(0))).toEqual([])
})

it("says the PDF saved and offers Make template and Dismiss, without a body paragraph", () => {
  const markup = html(3)
  expect(markup).toContain(templateCopy.exportedShort)
  expect(markup).toContain(templateCopy.exportedNudgeHeadline)
  expect(markup).toContain(`aria-label="${templateCopy.dismiss}"`)
  expect(markup).toContain(`<span>${templateCopy.makeTemplate}</span>`)
  expect(markup.match(/<p[ >]/g)).toHaveLength(1)
  expect(markup.match(/<button/g)).toHaveLength(2)
  expect(markup).not.toContain("·")
})

it.each([
  { name: "a deck", size: { w: 1920, h: 1080 }, back: [128, 72], front: [140, 79] },
  { name: "a 4:3 deck", size: { w: 1440, h: 1080 }, back: [128, 96], front: [140, 105] },
  { name: "a Story", size: { w: 1080, h: 1920, product: "page" }, back: [40, 71], front: [44, 78] },
  { name: "an A4 page", size: { w: 1414, h: 2000, product: "page" }, back: [50, 71], front: [55, 78] },
  { name: "a Square", size: { w: 1080, h: 1080, product: "page" }, back: [72, 72], front: [78, 78] },
] as const)("fans $name at its own shape, no taller than a deck", ({ size, back, front }) => {
  const markup = html(3, false, size)
  expect(pictures(markup)).toEqual([back, back, front])
  expect([...markup.matchAll(/style="width:(\d+)px"/g)].map((found) => Number(found[1]))).toEqual([
    back[0],
    back[0],
    front[0],
  ])
})

it("holds the fan still under reduced motion", () => {
  expect(html(3).match(/motion-reduce:transition-none"[^>]*><div[^>]*><div data-doom-slide/g)).toHaveLength(3)
})

it("shows the template is being made and takes no second click", () => {
  const markup = html(3, true)
  expect(markup).toContain(templateCopy.makingTemplate)
  expect(markup).toMatch(/<button[^>]*disabled=""/)
  expect(html(3)).not.toMatch(/disabled=""/)
})

it("rises above the bottom toolbar when the canvas is too narrow to sit beside it", () => {
  expect(html(3)).toContain("bottom-4")
  expect(html(3)).toContain("@max-[57.5rem]:bottom-18")
})
