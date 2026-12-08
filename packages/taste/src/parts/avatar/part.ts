import { choice, emphasis, emphases, filled, picture, text } from "../../block-props.js"
import { definePart } from "../define-part.js"
import { pictureFill } from "../picture-mask/part.js"
import { textLayer } from "../text-layer.js"
import { noPadding, originBox } from "../../block-tree.js"

export const avatarSizes = ["small", "medium", "large"] as const

export function initialsOf(person: string): string {
  const words = person.trim().split(/\s+/)
  const first = [...words[0]!][0] ?? ""
  const last = words.length > 1 ? ([...words.at(-1)!][0] ?? "") : ""
  return `${first}${last}`.toLocaleUpperCase()
}

export const avatar = definePart({
  name: "avatar",
  group: "media",
  tier: "simple",
  props: {
    name: text("Avatar"),
    person: filled("Maya Chen", "the person's name"),
    picture: picture(),
    size: choice([...avatarSizes, "badge"], "medium"),
    appearance: choice(["initials", "person", "portrait"], "initials"),
    emphasis,
  },
  variants: emphases,
  settings: {
    silhouette:
      "M0.5 0.04 C0.62 0.04 0.72 0.14 0.72 0.26 C0.72 0.38 0.62 0.48 0.5 0.48 C0.38 0.48 0.28 0.38 0.28 0.26 C0.28 0.14 0.38 0.04 0.5 0.04 Z M0.1 0.96 L0.1 0.88 C0.1 0.68 0.28 0.56 0.5 0.56 C0.72 0.56 0.9 0.68 0.9 0.88 L0.9 0.96 Z",
    sizes: {
      small: "{part.avatar.size.small}",
      badge: "{part.avatar.size.badge}",
      medium: "{part.avatar.size.medium}",
      large: "{part.avatar.size.large}",
    },
    initials: {
      small: { style: "label" },
      badge: { style: "label" },
      medium: { style: "body2", bold: true },
      large: { style: "heading" },
    },
    ring: "{part.avatar.ring}",
    figureInset: "{part.avatar.figure.inset}",
    figureRadius: "{part.avatar.figure.radius}",
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
    portraitStroke: "{part.avatar.portrait.stroke}",
  },
  build: (
    { name, person, picture, size, emphasis, appearance },
    { silhouette, sizes, initials, ring, figureInset, figureRadius, fills, inks, portraitStroke },
    _content,
    _kit,
    owner,
  ) => {
    const side = sizes[size]
    const circle = {
      geometry: { kind: "ellipse" },
      box: originBox(side, side),
      sizing: { w: "fixed", h: "fixed" },
    } as const
    if (appearance === "portrait")
      return {
        type: "shape",
        name,
        props: {
          ...circle,
          role: "picture",
          radius: 0,
          fills: pictureFill(picture, fills[emphasis], "fill", emphasis === "muted"),
          strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: "accent1" } }] : [],
          stroke: { weight: portraitStroke, align: "inside", dash: "solid" },
        },
      }
    if (picture !== "")
      return {
        type: "shape",
        name,
        props: {
          ...circle,
          fills: [
            {
              kind: "image",
              asset: picture,
              fit: "fill",
              ...(emphasis === "muted" ? { filters: { saturation: -1 } } : {}),
            },
          ],
          strokes: emphasis === "emphasised" ? [{ kind: "solid", color: { var: "accent1" } }] : [],
          stroke: { weight: ring, align: "outside", dash: "solid" },
        },
      }
    if (appearance === "person")
      return {
        type: "frame",
        name,
        props: {
          box: circle.box,
          sizing: circle.sizing,
          radius: figureRadius,
          fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
          layout: {
            mode: "row",
            gap: 0,
            padding: { t: figureInset, r: figureInset, b: figureInset, l: figureInset },
            align: "center-center",
          },
        },
        children: [
          {
            type: "shape",
            name: `${name} silhouette`,
            props: {
              geometry: {
                kind: "path",
                d: silhouette,
              },
              sizing: { w: "fill", h: "fill" },
              fills: [{ kind: "solid", color: { var: inks[emphasis] } }],
            },
          },
        ],
      }
    const layer = textLayer(
      { name, text: initialsOf(person), emphasis: "default", align: "center" },
      {
        ...initials[owner === "contact" ? "small" : size],
        color: { var: inks[emphasis] },
        alignV: "center",
      },
    )
    const { props } = layer
    const written = props?.text
    if (typeof written !== "object") throw new Error("avatar: its initials draw as text")
    return {
      ...layer,
      props: {
        ...props,
        ...circle,
        fills: [{ kind: "solid", color: { var: fills[emphasis] } }],
        stroke: { weight: ring, align: "outside", dash: "solid" },
        text: { ...written, fontRole: "body", resize: "fixed", wrap: "none", padding: noPadding },
      },
    }
  },
})
