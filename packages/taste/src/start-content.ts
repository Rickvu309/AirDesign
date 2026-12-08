import type { SlideContent, TreeNode } from "@airdesign/doom"

import { BlockPropertyError } from "./tree/index.js"
import { block } from "./catalog/index.js"
import { variablesOf } from "./variables/index.js"

const rows = [
  ["", "Column one", "Column two", "Column three"],
  ["Row one", "Text", "Text", "Text"],
  ["Row two", "Text", "Text", "Text"],
  ["Row three", "Text", "Text", "Text"],
]

function tableThatFits(look: Parameters<SlideContent>[0]): TreeNode | undefined {
  try {
    return block("table", { rows }, look)
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
}

export const startContent: SlideContent = ({ theme, size, values }) => {
  const variables = variablesOf(theme, size, values)
  const table = tableThatFits({ theme, size, ...(values === undefined ? {} : { values }) })
  return {
    text: [{ op: "insert", kind: "text", textStyle: "body", text: "- First point\n- Second point\n- Third point" }],
    grid:
      table === undefined
        ? []
        : [
            {
              op: "paste",
              box: { x: Number(variables["layout.margin.side"]), y: Number(variables["layout.region.body.y"]) },
              piece: table,
            },
          ],
  }
}
