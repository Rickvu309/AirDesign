import { address, BlockPropertyError, filled, picture, text } from "../block-props.js"
import { defineBlock } from "./define-block.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const clipLength = /^(\d{1,2}:)?\d{1,2}:\d{2}$/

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
            kit.part(
              "video-placeholder",
              { name: "Frame", poster, video: clip, size: "large" },
              {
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
              },
            ),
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
