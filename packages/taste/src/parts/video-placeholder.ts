import { address, choice, emphasis, emphases, picture, text } from "../block-props.js"
import { definePart } from "./define-part.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

export const videoPlaceholder = definePart({
  name: "video-placeholder",
  group: "media",
  tier: "simple",
  props: {
    name: text("Video"),
    poster: picture(),
    video: address(),
    size: choice(["small", "regular", "large"], "regular"),
    emphasis,
  },
  variants: emphases,
  settings: {
    arrowPath: "M0.385 0.3 L0.731 0.5 L0.385 0.7 Z",
    plays: {
      small: "{part.video-placeholder.play.small}",
      regular: "{part.video-placeholder.play.regular}",
      large: "{part.video-placeholder.play.large}",
    },
    radius: "{part.video-placeholder.radius}",
    discs: {
      default: "{part.video-placeholder.disc.default}",
      emphasised: "{part.video-placeholder.disc.emphasised}",
      muted: "{part.video-placeholder.disc.muted}",
    },
    glyph: "{part.video-placeholder.glyph}",
    empty: "background2",
  },
  build: ({ name, poster, video, size, emphasis }, { arrowPath, plays, radius, discs, glyph, empty }) => ({
    type: "frame",
    name,
    props: {
      sizing: { w: "fill", h: "fill" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "linear", min: 0, max: 1 },
        padding: flat,
      },
      ...(video === "" ? {} : { link: video }),
    },
    children: [
      {
        type: "shape",
        name: `${name} poster`,
        props: {
          role: "picture",
          geometry: { kind: "rect" },
          plot: { x: [0, 1], y: [0, 1] },
          fills: [
            poster === ""
              ? { kind: "solid", color: { var: empty } }
              : {
                  kind: "image",
                  asset: poster,
                  fit: "fill",
                  ...(emphasis === "muted" ? { filters: { saturation: -1 } } : {}),
                },
          ],
        },
      },
      {
        type: "frame",
        name: `${name} play`,
        props: {
          box: { x: 0, y: 0, w: plays[size], h: plays[size], rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          plot: { x: 1 / 2, y: 1 / 2, align: "center-center" },
          radius,
          fills: [{ kind: "solid", color: discs[emphasis] }],
          layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
        },
        children: [
          {
            type: "shape",
            name: `${name} play glyph`,
            props: {
              geometry: { kind: "path", d: arrowPath },
              sizing: { w: "fill", h: "fill" },
              fills: [{ kind: "solid", color: glyph }],
            },
          },
        ],
      },
    ],
  }),
})
