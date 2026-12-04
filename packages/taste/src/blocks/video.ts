import { drawBlock } from "../block-tree.js"
import { address, BlockPropertyError, filled, picture, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const clipLength = /^(\d{1,2}:)?\d{1,2}:\d{2}$/

function clipFrame(poster: string, clip: string) {
  const side = "{part.video-placeholder.play.large}"
  return drawBlock({
    type: "frame",
    name: "Frame",
    props: {
      box: {
        x: 0,
        y: 0,
        w: "{layout.region.video.w}",
        h: "{layout.region.video.h}",
        rotation: 0,
        flipH: false,
        flipV: false,
      },
      sizing: { w: "fixed", h: "fixed" },
      layout: {
        mode: "plot",
        x: { kind: "linear", min: 0, max: 1 },
        y: { kind: "linear", min: 0, max: 1 },
        padding: flat,
      },
      ...(clip === "" ? {} : { link: clip }),
    },
    children: [
      {
        type: "shape",
        name: "Frame poster",
        props: {
          role: "picture",
          geometry: { kind: "rect" },
          plot: { x: [0, 1], y: [0, 1] },
          fills: [
            poster === ""
              ? { kind: "solid", color: { var: "background2" } }
              : { kind: "image", asset: poster, fit: "fill" },
          ],
        },
      },
      {
        type: "frame",
        name: "Frame play",
        props: {
          box: { x: 0, y: 0, w: side, h: side, rotation: 0, flipH: false, flipV: false },
          sizing: { w: "fixed", h: "fixed" },
          plot: { x: 1 / 2, y: 1 / 2, align: "center-center" },
          radius: "{part.video-placeholder.radius}",
          fills: [{ kind: "solid", color: "{part.video-placeholder.disc.default}" }],
          layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
        },
        children: [
          {
            type: "shape",
            name: "Frame play glyph",
            props: {
              geometry: { kind: "path", d: "M0.385 0.3 L0.731 0.5 L0.385 0.7 Z" },
              sizing: { w: "fill", h: "fill" },
              fills: [{ kind: "solid", color: "{part.video-placeholder.glyph}" }],
            },
          },
        ],
      },
    ],
  })
}

export const video = defineBlock({
  name: "video",
  need: "show",
  purpose: "Show a clip as the evidence: a poster frame with a play mark, its caption and length.",
  guidance:
    "Place it on its own slide: the clip fills most of the slide, so the caption names it. Give poster the https address of a frame from the clip that shows its subject, never a black or title frame, and keep its subject clear of the centre where the play mark sits. Give video the clip's https address so a click opens it. Write the caption as one sentence that says what the clip shows or why it matters, and say when it carries captions or has a transcript. Give length as minutes and seconds, such as 2:06. One block holds one clip; several clips go in picture-grid with their posters.",
  layout: "grid",
  fills: "slide",
  minimum: { w: "{sizing.video.minimum.w}", h: "{sizing.video.minimum.h}" },
  props: {
    poster: picture(),
    video: address(),
    caption: filled("NASA’s recap of the Artemis II launch, from the crew walkout to liftoff, with English captions"),
    length: text("2:06", "the clip's length as minutes and seconds, such as 2:06, or empty when it is not known"),
  },
  variants: [],
  build: ({ poster, video: clip, caption, length }, kit) => {
    const time = length.trim()
    if (time !== "" && !clipLength.test(time))
      throw new BlockPropertyError("length", "video: give length as minutes and seconds, such as 2:06.")
    return {
      type: "frame",
      name: "Video",
      props: {
        box: { x: 0, y: 0, w: "{layout.slide.w}", h: "{layout.slide.h}", rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: 0,
          padding: { ...flat, t: "{space.1200}" },
          align: "top-center",
        },
      },
      children: [
        {
          type: "frame",
          name: "Clip",
          props: {
            box: { x: 0, y: 0, w: "{layout.region.video.w}", h: 0, rotation: 0, flipH: false, flipV: false },
            sizing: { w: "fixed", h: "hug" },
            layout: { mode: "column", gap: "{gap.related}", padding: flat, align: "top-left" },
          },
          children: [
            clipFrame(poster, clip),
            kit.part("caption", {
              name: "Caption",
              text: time === "" ? caption : `${caption.trim()}\u00a0·\u00a0${time}`,
            }),
          ],
        },
      ],
    }
  },
  advice: "Shorten the caption to the sentence that names the clip.",
})
