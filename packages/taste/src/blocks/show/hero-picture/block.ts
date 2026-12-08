import { choice, filled, picture, text } from "../../../block-props.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { originBox } from "../../../block-tree.js"

export const heroPicture = defineBlock({
  name: "hero-picture",
  evidence: ["A lead image and a short headline", "Photos or screens of the real thing"],
  purpose: "Open a story or a section with a picture across the whole slide and a short headline on it.",
  guidance:
    "Place it on its own slide. Give picture the https address of a sharp photo at least 1920 px wide of the place, product or people the headline names. Keep the headline to two lines; the kicker is optional. Set side to top when the picture's subject sits low.",
  layout: "grid",
  fills: "slide",
  minimum: { w: "{sizing.heroPicture.minimum.w}", h: "{sizing.heroPicture.minimum.h}" },
  props: {
    picture: picture(),
    kicker: text("Hamburg terminal visit"),
    headline: filled("Altenwerder works through the night"),
    side: choice(["bottom", "top"], "bottom"),
  },
  variants: [],
  build: ({ picture, kicker, headline, side }, kit) =>
    kit.part(
      "picture-mask",
      { name: "Hero", picture, treatment: "backdrop" },
      {
        box: originBox("{layout.slide.w}", "{layout.slide.h}"),
        sizing: { w: "fixed", h: "fixed" },
        layout: {
          mode: "column",
          gap: 0,
          padding: {
            t: "{space.1200}",
            r: "{space.1200}",
            b: "{space.1200}",
            l: "{space.1200}",
          },
          align: side === "top" ? "top-left" : "bottom-left",
        },
        children: [
          kit.part(
            "card",
            { name: "Band" },
            {
              box: originBox("{layout.region.hero.w}", 0),
              sizing: { w: "fixed", h: "hug" },
              layout: {
                mode: "column",
                gap: "{space.200}",
                padding: { t: "{space.600}", r: "{space.600}", b: "{space.600}", l: "{space.600}" },
                align: "top-left",
              },
              children: [
                ...(kicker === ""
                  ? []
                  : [kit.part("kicker", { name: "Kicker", text: kicker, emphasis: "emphasised" })]),
                kit.part("header", { name: "Headline", text: headline, size: "large" }),
              ],
            },
          ),
        ],
      },
    ),
})
