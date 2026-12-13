import { type Child, drawBlock, noPadding, originBox, type TemplateNode } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"
import { textLayer } from "../../parts/text-layer.js"

export const fieldTop = (kit: Kit) => kit.number("{sizing.zoneService.tab}") + kit.number("{space.300}")

export function tabbedField(
  kit: Kit,
  {
    name,
    width,
    content,
    bare,
  }: { readonly name: string; readonly width: number; readonly content: Child; readonly bare: boolean },
): Child {
  const pad = kit.number("{space.300}")
  const tab = kit.number("{sizing.zoneService.tab}")
  const paint = bare ? [] : [{ kind: "solid", color: { var: "background2" } } as const]
  const label: TemplateNode = textLayer(
    { name: `${name} name`, text: name, emphasis: "muted" },
    { style: "label", alignV: "center", hug: true },
  )
  return drawBlock({
    type: "frame",
    name,
    props: {
      box: originBox(width, 0),
      sizing: { w: "fixed", h: "hug" },
      layout: { mode: "column", gap: 0, padding: noPadding, align: "top-left" },
    },
    children: [
      ...(bare
        ? []
        : [
            {
              type: "frame",
              name: `${name} tab`,
              props: {
                box: originBox(0, tab),
                sizing: { w: "hug", h: "fixed" },
                radius: ["{radius.card}", "{radius.card}", 0, 0],
                fills: paint,
                layout: { mode: "row", gap: 0, padding: { ...noPadding, l: pad, r: pad }, align: "center-left" },
              },
              children: [label],
            } satisfies TemplateNode,
          ]),
      {
        type: "frame",
        name: `${name} field`,
        props: {
          sizing: { w: "fill", h: "hug" },
          radius: bare ? 0 : [0, "{radius.card}", "{radius.card}", "{radius.card}"],
          fills: paint,
          layout: {
            mode: "column",
            gap: 0,
            padding: { ...noPadding, t: bare ? tab + pad : pad, b: pad },
            align: "top-center",
          },
        },
        children: [content as TemplateNode],
      },
    ],
  })
}
