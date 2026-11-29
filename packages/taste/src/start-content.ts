import type { SlideContent } from "@airdesign/doom"

import { block } from "./blocks/index.js"
import { variablesOf } from "./variables.js"

export const startContent: SlideContent = ({ theme, size }) => {
  const variables = variablesOf(theme, size)
  return {
    text: [{ op: "insert", kind: "text", textStyle: "body", text: "- First point\n- Second point\n- Third point" }],
    grid: [
      {
        op: "paste",
        box: { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) },
        piece: block(
          "table",
          {
            rows: [
              ["", "Column one", "Column two", "Column three"],
              ["Row one", "Text", "Text", "Text"],
              ["Row two", "Text", "Text", "Text"],
              ["Row three", "Text", "Text", "Text"],
            ],
          },
          { theme, size },
        ),
      },
    ],
  }
}
