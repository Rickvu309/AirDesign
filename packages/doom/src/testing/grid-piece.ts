import type { TreeNode } from "../history/doom-tree.js"
import { spot, words } from "./doom-fixtures-art.js"

export function gridPiece(name: string, rows: readonly (readonly string[])[], w = 1680): TreeNode {
  const columns = Math.max(1, ...rows.map((row) => row.length))
  return {
    type: "frame",
    name,
    props: {
      box: spot(0, 0, w, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: {
        mode: "grid",
        columns: Array.from({ length: columns }, () => ({ fr: 1 })),
        rows: rows.map(() => "hug"),
        gap: 0,
        padding: { t: 0, r: 0, b: 0, l: 0 },
      },
    },
    children: rows.flatMap((row, at) =>
      row.flatMap((chars, col): TreeNode[] =>
        chars === ""
          ? []
          : [
              {
                type: "shape",
                name: `Cell ${String(at + 1)}.${String(col + 1)}`,
                props: {
                  geometry: { kind: "rect" },
                  sizing: { w: "fill", h: "hug" },
                  cell: { row: at, col },
                  text: words(chars, { resize: "height" }),
                },
              },
            ],
      ),
    ),
  }
}
