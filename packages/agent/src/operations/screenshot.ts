import { screenshotWidths } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { told } from "../answer.js"
import { defineOperation } from "../operation.js"

export const screenshot = defineOperation({
  name: "screenshot",
  fields: ["target", "width"],
  example: "screenshot({ target: slide })",
  run: (at, { target, width }) => {
    const slide = doom.slideOf(at.view, at.node(target, "target").id)
    const native = doom.deckOf(at.view).size.w
    const usual = Math.min(screenshotWidths.usual, native)
    const most = Math.min(screenshotWidths.most, native)
    const least = Math.min(screenshotWidths.least, most)
    if (width !== undefined && (!Number.isInteger(width) || (width as number) < least || (width as number) > most))
      return at.refuse(
        told(false, {
          ok: false,
          refusal: "field",
          field: "width",
          note: `field width. Give a whole number of pixels from ${String(least)} to ${String(most)}, or leave width out for ${String(usual)}.`,
        }),
      )
    if (slide !== undefined) at.screenshot(slide, (width as number | undefined) ?? usual)
  },
})
