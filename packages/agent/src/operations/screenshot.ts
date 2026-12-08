import * as doom from "@airdesign/doom"

import { defineOperation } from "../operation.js"

export const screenshot = defineOperation({
  name: "screenshot",
  fields: ["target"],
  example: "screenshot({ target: slide })",
  run: (at, { target }) => {
    const slide = doom.slideOf(at.view, at.node(target, "target").id)
    if (slide !== undefined) at.screenshot(slide)
  },
})
