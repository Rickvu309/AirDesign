import { textFromMarkdown } from "@airdesign/doom"
import { drawBlock, originBox } from "../../../tree/index.js"

type Lettering = {
  readonly size: `{size.${number}}`
  readonly color?: `{color.${string}}`
  readonly bold?: boolean
  readonly italic?: boolean
  readonly caps?: boolean
  readonly align?: "left" | "right"
  readonly width?: number
  readonly hug?: boolean
}

export function words(name: string, text: string, look: Lettering): ReturnType<typeof drawBlock> {
  const parsed = textFromMarkdown(text, "caption")
  const runs = parsed.spans.length === 0 ? [{ end: parsed.chars.length }] : parsed.spans
  return drawBlock({
    type: "shape",
    name,
    props: {
      geometry: { kind: "rect" },
      ...(look.width === undefined ? {} : { box: originBox(look.width, 0) }),
      sizing: { w: look.width !== undefined ? "fixed" : look.hug ? "hug" : "fill", h: "hug" },
      text: {
        ...parsed,
        spans: runs.map((span) => ({
          ...span,
          font: "{font.serviceBlueprint}",
          size: look.size,
          ...(look.color ? { color: look.color } : {}),
          ...(look.bold ? { bold: true } : {}),
          ...(look.italic ? { italic: true } : {}),
          ...(look.caps ? { case: "upper" as const } : {}),
        })),
        paras: parsed.paras.map((para) => ({ ...para, align: look.align ?? "left", wrap: "pretty" as const })),
        ...(look.hug ? { resize: "widthAndHeight" } : {}),
      },
    },
  })
}
