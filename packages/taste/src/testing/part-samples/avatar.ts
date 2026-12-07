import type { Kit } from "../../parts/define-part.js"
import type { Case, PartSample } from "./sample.js"

const captions: Readonly<Record<string, { readonly size: string; readonly width: number }>> = {
  small: { size: "compact", width: 250 },
  medium: { size: "regular", width: 290 },
  large: { size: "body", width: 375 },
}

export function avatarSpecimens(
  kit: Kit,
  { person, picture }: Readonly<Record<string, unknown>>,
): readonly PartSample[] {
  const cases: readonly (Case & { readonly person: unknown; readonly appearance?: string })[] = [
    ...["default", "emphasised", "muted"].map((emphasis) => ({ emphasis, person })),
    { hard: "Long text", person: "Alexandria Morgan Montgomery" },
    { hard: "Empty text", person, appearance: "person" },
    { hard: "Number text", person: "1,248.75" },
  ]
  return cases.flatMap(({ hard, emphasis = "default", person, appearance = "initials" }) =>
    ["small", "medium", "large"].map((size) => {
      const props = { emphasis, person, size }
      const avatar = kit.part(
        "avatar",
        { ...props, appearance, name: "Fallback" },
        appearance === "person" && size === "large" ? { clip: true } : {},
      )
      if (hard === "Empty text") return { hard, props, node: avatar, empty: true }
      const caption = captions[size]!
      const example =
        hard === undefined
          ? kit.part("avatar", { ...props, picture, name: "Photo" })
          : kit.part(
              "caption",
              { name: "Input", text: person, size: caption.size },
              hard === "Long text"
                ? {
                    box: { x: 0, y: 0, w: caption.width, h: 0, rotation: 0, flipH: false, flipV: false },
                    sizing: { w: "fixed", h: "hug" },
                  }
                : { sizing: { w: "hug", h: "hug" } },
            )
      return {
        hard,
        props,
        node: {
          type: "frame",
          name: "Avatar comparison",
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "row",
              gap: 24,
              padding: { t: 0, r: 0, b: 0, l: 0 },
              align: "center-center",
            },
          },
          children: hard === undefined ? [example, avatar] : [avatar, example],
        },
      }
    }),
  )
}
