import type { Span, TextStyleName } from "@airdesign/doom"
import type { Emphasis } from "../block-props.js"
import type { TemplateNode } from "../block-tree.js"

const colors = { default: undefined, emphasised: { var: "accent1" }, muted: { var: "text2" } } as const

export function textLayer(
  { name, text, emphasis }: { readonly name: string; readonly text: string; readonly emphasis: Emphasis },
  {
    style,
    color,
    figures,
  }: { readonly style: TextStyleName; readonly color?: Span["color"]; readonly figures?: Span["figures"] },
): TemplateNode {
  const ink = colors[emphasis] ?? color
  return {
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      sizing: { w: "fill", h: "hug" },
      text: {
        chars: text,
        spans:
          text.length === 0 || (ink === undefined && figures === undefined)
            ? []
            : [
                {
                  end: text.length,
                  ...(ink === undefined ? {} : { color: ink }),
                  ...(figures === undefined ? {} : { figures }),
                },
              ],
        paras: text.split("\n").map(() => ({})),
        style,
        resize: "height",
        alignV: "top",
      },
    },
  }
}
