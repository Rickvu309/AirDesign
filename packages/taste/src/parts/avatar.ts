import { choice, emphasis, emphases, filled, picture, text } from "../block-props.js"
import { definePart } from "./definition.js"
import { textLayer } from "./text-layer.js"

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
    size: choice(avatarSizes, "medium"),
    emphasis,
  },
  variants: emphases,
  settings: {
    sizes: {
      small: "{part.avatar.size.small}",
      medium: "{part.avatar.size.medium}",
      large: "{part.avatar.size.large}",
    },
    styles: { small: "label", medium: "heading", large: "title" },
    ring: "{part.avatar.ring}",
    fills: { default: "background2", emphasised: "accent1", muted: "background2" },
    inks: { default: "text", emphasised: "background", muted: "text2" },
  },
  build: ({ name, person, picture, size, emphasis }, { sizes, styles, ring, fills, inks }) => {
    const side = sizes[size]
    const circle = {
      geometry: { kind: "ellipse" },
      box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
      sizing: { w: "fixed", h: "fixed" },
    } as const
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
    const layer = textLayer(
      { name, text: initialsOf(person), emphasis: "default", align: "center" },
      { style: styles[size], color: { var: inks[emphasis] }, alignV: "center" },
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
        text: { ...written, fontRole: "body", resize: "fixed", wrap: "none", padding: { t: 0, r: 0, b: 0, l: 0 } },
      },
    }
  },
})
