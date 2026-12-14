import type { LayoutFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { flat } from "../../../families/graphs/index.js"

const fixed = { w: "fixed", h: "fixed" } as const
const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })

export function keyFrames(kit: Kit, { tips, lit }: { readonly tips: boolean; readonly lit: boolean }): LayoutFrame[] {
  const keyEntries = [
    ...(tips
      ? [
          {
            name: "branch tip",
            mark: "flag up" as const,
            part: "flag",
            emphasis: "default" as const,
            w: kit.number("{sizing.gitGraph.flag.w}"),
            h: kit.number("{sizing.gitGraph.flag.h}"),
            words: "Branch tip",
          },
        ]
      : []),
    ...(!lit
      ? []
      : [
          {
            name: "highlighted route",
            mark: undefined,
            part: "dot",
            emphasis: "emphasised" as const,
            w: kit.number("{sizing.gitGraph.commit.w}"),
            h: kit.number("{sizing.gitGraph.commit.h}"),
            words: "Highlighted route",
          },
        ]),
  ]
  return keyEntries.length === 0
    ? []
    : [
        {
          type: "frame",
          name: "Key",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "column", gap: kit.number("{space.050}"), padding: flat, align: "top-left" },
          },
          children: keyEntries.map(({ name, mark, part, emphasis, w, h, words }): LayoutFrame => ({
            type: "frame",
            name: `Key: ${name}`,
            props: {
              sizing: { w: "fill", h: "hug" },
              layout: { mode: "row", gap: kit.number("{space.150}"), padding: flat, align: "center-left" },
            },
            children: [
              {
                type: "frame",
                name: `Key: ${name} slot`,
                props: {
                  box: box(0, 0, kit.number("{sizing.gitGraph.flag.w}"), h),
                  sizing: fixed,
                  layout: { mode: "row", gap: 0, padding: flat, align: "center-left" },
                },
                children: [
                  kit.part(
                    "git-commit",
                    { name: `Key: ${name} ${part}`, emphasis, ...(mark === undefined ? {} : { mark }) },
                    { box: box(0, 0, w, h), sizing: fixed },
                  ),
                ],
              } satisfies LayoutFrame,
              kit.part(
                "label",
                { name: `Key: ${name} words`, text: words, size: "caption", emphasis: "muted", fit: "hug" },
                { sizing: { w: "hug", h: "hug" } },
              ),
            ],
          })),
        } satisfies LayoutFrame,
      ]
}
