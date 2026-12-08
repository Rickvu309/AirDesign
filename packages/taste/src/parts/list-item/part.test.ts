import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import type { Emphasis } from "../../block-props.js"
import { drawnPart, looks } from "../../testing/drawn-part.js"

describe("the list item", () => {
  for (const look of looks)
    it(`paints its words in the full text colour by default and grey only when muted, in ${look.label}`, () => {
      const ink = (emphasis: Emphasis) =>
        drawnPart((kit) => kit.part("list-item", { name: "Points", text: "Stores open\nOrders ship", emphasis }), look)
          .layer("Points")
          .resolved.text!.lines.flatMap((line) => line.runs.map((run) => run.color))
      expect(new Set(ink("default"))).toEqual(new Set([doom.resolveColor({ var: "text" }, look.theme)]))
      expect(new Set(ink("muted"))).toEqual(new Set([doom.resolveColor({ var: "text2" }, look.theme)]))
    })
})
