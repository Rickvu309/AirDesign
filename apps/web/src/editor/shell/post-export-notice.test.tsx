import { renderToStaticMarkup } from "react-dom/server"
import { expect, it, vi } from "vitest"
import type * as doom from "@airdesign/doom"
import { templateCopy } from "@/copy/template-copy"
import { PostExportNotice } from "./post-export-notice"

vi.mock("@airdesign/render", () => ({
  DoomSlide: ({ slide }: { slide: string }) => <i data-preview={slide} />,
}))

const view = {} as doom.Doom
const slides = (count: number) => Array.from({ length: count }, (_, at) => `s:${String(at + 1)}` as doom.NodeId)
const html = (count: number, making = false) =>
  renderToStaticMarkup(
    <PostExportNotice
      view={view}
      slides={slides(count)}
      making={making}
      onMakeTemplate={() => undefined}
      onDismiss={() => undefined}
    />,
  )

it("fans at most three of the exported slides", () => {
  expect(html(7).match(/data-preview=/g)).toHaveLength(3)
  expect(html(1).match(/data-preview=/g)).toHaveLength(1)
  expect(html(0)).not.toContain("data-preview")
})

it("says the PDF saved and offers Make template and Dismiss, without a body paragraph", () => {
  const markup = html(3)
  expect(markup).toContain(templateCopy.exportedShort)
  expect(markup).toContain(templateCopy.exportedNudgeHeadline)
  expect(markup).toContain(`aria-label="${templateCopy.dismiss}"`)
  expect(markup).toContain(`<span>${templateCopy.makeTemplate}</span>`)
  expect(markup.match(/<p[ >]/g)).toHaveLength(1)
  expect(markup).not.toContain("·")
})

it("holds the fan still under reduced motion", () => {
  expect(html(3).match(/motion-reduce:transition-none"><div class="relative aspect-video/g)).toHaveLength(3)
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
