import { lineArrowheads, type Refusal } from "@airdesign/doom"

type Expectation = NonNullable<Refusal["expect"]>

const fieldForms = {
  "node-id": "1 to 16 of a-z or 0-9, a colon, then 1 to 12 digits.",
  "node-id-or-null": "A node id, or null.",
  "theme-color": "A theme colour, lighter or darker by a percent, or #rrggbb.",
  "font-name": "A letter or digit, then up to 99 letters, digits or spaces.",
  "icon-name": "Letters, digits and dashes, or group/name.",
  "target-role": "A node id, <slide>.title, or *.title.",
  hex: "#rrggbb.",
  "color-or-none": "A theme colour, lighter or darker by a percent, #rrggbb, or none.",
  fill: "A colour, none, {image} or {gradient}.",
  "nonempty-string": "A non-empty string.",
  string: "A string.",
  "safe-string": "A string with no control characters or lone surrogates.",
  object: "An object.",
  list: "A list.",
  boolean: "true or false.",
  pair: "Two values.",
  quad: "Four values.",
  link: "An https or mailto address, or a slide id.",
  "link-or-none": "https, mailto, a slide id, or none.",
  "language-tag": "A language tag such as ja, ko or zh-Hant.",
  padding: "A padding number or t, r, b, l in pixels.",
  "crop-sides": "Percents cut from left, top, right and bottom, each from 0 to 99, leaving some of the picture.",
  "single-line": "One line.",
  "end-arrow": `true, false, or one of ${lineArrowheads.join(", ")}.`,
  "move-nodes": "Layers to move.",
  layer: "A frame or a shape.",
  "unlocked-layer": "This layer is locked. Unlock it or choose another.",
  "slide-place": "A place on the slide.",
  slide: "A slide.",
  "read-slide-id": "A slide id from get.",
  "read-slide-group": "a slide group id from get, where a slide line ends with group=<id>",
  "populated-slide-group": "a slide group with at least one slide from get",
  "group-slide-or-null": "a slide id in that group, or null to put these first",
  "other-slide-group": "Use a different slide group.",
  "other-slide-or-null": "Use a different slide, or null to put these first.",
  "slide-group-or-new": "A slide group id, or new.",
  "slide-or-group": "Slide ids, or one slide group id.",
  "after-slide": "A slide id, or null to put it first.",
  "before-or-after-group": "Use before or after with a slide group id. Use after null to put it first.",
  "before-group-only": "Use before only to move a whole slide group. For slides, use after.",
  "first-in-group": "A slide id. Name the group and after null to put it first.",
  "copyable-node": "A slide, a frame or a shape.",
  "valid-piece": "A piece whose layers each hold valid fields.",
  "block-root": "A frame placed as a block, which holds an origin.",
  "unique-names": "A piece whose layers each have a name no sibling shares.",
  "slide-or-frame": "A slide or a frame.",
  "deck-look": "A name, nameFollows, language, size, theme, colors or fonts.",
  "variables-intent": "Set the deck size with variables({ size: { w, h } }).",
  "product-fixed": "A file keeps the product it was made as.",
  "destination-slide": "a destination slide id",
  "after-sibling": "Another sibling, or null to put it first. Leave it out to put it last.",
  "same-parent": "Layers that share one parent.",
  frame: "A frame.",
  target: "A node id, a slide role, or every slide's role.",
  "slide-role": "A slide id, then .title, .subtitle or .body.",
  "needs-text": "a text layer",
  "crop-fit": "fit crop, or no fit.",
  "insert-or-text": "Insert or text, not both.",
  "needs-layout": "a row, column or grid layout",
  "flow-layout": "a row or column layout",
  "layout-places": "Leave x and y out: this frame's layout places its layers. Order them with after.",
  "grid-tracks": "A grid layout with columns and rows, each a count or a list of tracks.",
  "content-room": "A box the block's content fits in.",
  "line-attachment": "A shape or an image on the same slide, not the line itself.",
  "path-data": "SVG path data.",
  "stroke-sides": "none, or widths from 0 to 200 for any of t, r, b and l.",
  "horizontal-align": "left, center, right, or a place such as top-left or center-center.",
  "picture-fill":
    "An object with image: an https address, brand:<name or domain> for a logo, a data: image, or an asset read from the deck.",
  "named-icon": "An icon name such as star, arrow-right or trending-up.",
  "gradient-stops": "One stop from 0 to 1 for each gradient colour, each at or after the one before.",
  "gradient-opacities": "One opacity from 0 to 1 for each gradient colour.",
  "adjust-handles": "A shape with handles, such as roundRect, rightArrow or star5.",
  "short-name": "A name of up to 40 small letters, digits and dashes, such as juice.",
  "half-beats": "A length in whole or half beats, such as 4 or 4.5.",
  "film-file": "A film. Decks and pages hold none of these.",
  "shot-within-itself": "A shot that does not show this one, directly or through another shot.",
  batch: "One to five hundred changes.",
} satisfies Record<
  Exclude<
    Expectation,
    | { readonly min: number }
    | { readonly max: number }
    | { readonly has: number }
    | { readonly options: readonly string[] }
  >["code"],
  string
>

const counted = (count: number) => count.toLocaleString("en-US")

function expectationWords(expect: Expectation): string {
  switch (expect.code) {
    case "number-range":
      return `A number from ${expect.min} to ${expect.max}.`
    case "integer-range":
      return `A whole number from ${expect.min} to ${expect.max}.`
    case "list-min":
      return expect.min <= 1 ? "A list of at least one." : `A list of at least ${expect.min}.`
    case "one-of":
      return `One of ${expect.options.join(", ")}.`
    case "path-length":
      return `SVG path data, up to ${expect.max} characters.`
    case "words-found":
      if (expect.has === 0) return "Words this text holds, without markdown marks."
      if (expect.has === 1) return "This text holds these words once. Leave nth out."
      return `This text holds these words ${counted(expect.has)} times. Add nth, 1 to ${counted(expect.has)}, or find more of the words.`
    case "text-paragraphs":
      return `A text of at most ${counted(expect.max)} paragraphs; this one has ${counted(expect.has)}. Split it across text layers.`
    case "text-spans":
      return `A text of at most ${counted(expect.max)} changes of style; this one has ${counted(expect.has)}. Split it across text layers.`
    case "layer-depth":
      return `A layer at most ${counted(expect.max)} frames deep; this one would sit ${counted(expect.has)} deep. Ungroup or move it out of a frame first.`
    default:
      return fieldForms[expect.code]
  }
}

export function refusalCopy(refusal: Pick<Refusal, "fault" | "expect">): {
  readonly form?: string
  readonly needs?: string
} {
  if (refusal.expect === undefined) return {}
  const text = expectationWords(refusal.expect)
  return refusal.fault === "needs" ? { needs: text } : { form: text }
}
