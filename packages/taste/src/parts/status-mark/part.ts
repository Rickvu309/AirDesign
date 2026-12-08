import { choice, level, emphasis, emphases, text } from "../../block-props.js"
import { type TemplateNode, noPadding, originBox } from "../../block-tree.js"
import { definePart } from "../define-part.js"
import { ratingGlyph, ratingLevels } from "../rating/part.js"
import { textLayer } from "../text-layer.js"
import { tickPath } from "../tick-box/part.js"

export const states = ["positive", "caution", "negative", "neutral"] as const
export const markSizes = ["regular", "large"] as const

export const stepStates = ["done", "current", "later"] as const
export const stepInks = {
  done: { default: "text", emphasised: "accent1", muted: "text2" },
  current: { default: "accent1", emphasised: "accent1", muted: "text2" },
  later: { default: "text2", emphasised: "text2", muted: "text2" },
  number: { default: "text", emphasised: "text", muted: "text2" },
} as const
type Named = `{${string}}`

const stroke = (name: string, w: Named | number, h: Named | number, ink: Named, round = false): TemplateNode => ({
  type: "shape",
  name,
  props: {
    geometry: round ? { kind: "ellipse" } : { kind: "rect" },
    box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
    sizing: { w: "fixed", h: "fixed" },
    fills: [{ kind: "solid", color: ink }],
  },
})

export const statusMark = definePart({
  name: "status-mark",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Mark"),
    state: choice(states, "neutral"),
    size: choice([...markSizes, "small"], "regular"),
    treatment: choice(["signal", "rating-glyph", "step-number", "step-dot"], "signal"),
    stepState: choice(stepStates, "later"),
    step: level(1, 9),
    emphasis,
  },
  variants: emphases,
  settings: {
    step: {
      dot: "{part.status-mark.step.dot}",
      current: "{part.status-mark.step.current}",
      number: "{part.status-mark.step.number}",
      tick: "{part.status-mark.step.tick}",
      weight: "{part.status-mark.step.weight}",
      radius: "{part.status-mark.step.radius}",
      words: "label",
      onInk: "background",
    },
    sizes: {
      regular: "{part.status-mark.size}",
      large: "{part.status-mark.size.large}",
      small: "{part.status-mark.rating.small}",
    },
    rating: {
      sizes: {
        small: "{part.status-mark.rating.small}",
        regular: "{part.status-mark.rating.regular}",
      },
      weight: "{part.status-mark.rating.weight}",
      ink: "{part.status-mark.rating.ink}",
      faded: "{part.status-mark.rating.faded}",
    },
    ratingValues: { positive: ratingLevels, caution: ratingLevels / 2, negative: 0 },
    unknown: { text: "—", look: { style: "label", hug: true } },
    length: "{part.status-mark.length}",
    weight: "{part.status-mark.weight}",
    arm: "{part.status-mark.arm}",
    tall: "{part.status-mark.tall}",
    gap: "{part.status-mark.gap}",
    radius: "{part.status-mark.radius}",
    ink: "{part.status-mark.glyph}",
    fills: {
      positive: "{part.status-mark.positive}",
      caution: "{part.status-mark.caution}",
      negative: "{part.status-mark.negative}",
      neutral: "{part.status-mark.neutral}",
    },
    faded: "{part.status-mark.faded}",
  },
  build: ({ name, state, size, emphasis, treatment, stepState, step }, settings, _content, kit) => {
    if (treatment === "rating-glyph") {
      const { rating, ratingValues, unknown } = settings
      if (state === "neutral") return textLayer({ name, text: unknown.text, emphasis, align: "center" }, unknown.look)
      const side =
        size === "large" ? 2 * kit.number(rating.sizes.regular) - kit.number(rating.sizes.small) : rating.sizes[size]
      return ratingGlyph({ name, level: ratingValues[state], side, emphasis }, rating)
    }
    if (treatment === "step-number" || treatment === "step-dot") {
      const { dot, current, tick, weight, radius, words, onInk } = settings.step
      const number = size === "regular" ? settings.step.number : settings.sizes[size]
      const sized = (w: Named, h: Named) => ({
        box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "fixed" } as const,
      })
      const ink = (stage: (typeof stepStates)[number]) => ({
        kind: "solid" as const,
        color: { var: stepInks[stage][emphasis] },
      })
      const outline = { strokes: [ink("later")], stroke: { weight, align: "inside", dash: "solid" } as const }
      if (treatment === "step-dot")
        return {
          type: "shape",
          name,
          props: {
            geometry: stepState === "current" ? { kind: "rect" } : { kind: "ellipse" },
            ...sized(stepState === "current" ? current : dot, dot),
            ...(stepState === "current" ? { radius } : {}),
            ...(stepState === "later" ? outline : { fills: [ink(stepState)] }),
          },
        }
      if (stepState === "done")
        return {
          type: "frame",
          name,
          props: {
            ...sized(number, number),
            radius,
            fills: [ink("done")],
            layout: { mode: "row", gap: 0, padding: noPadding, align: "center-center" },
          },
          children: [
            {
              type: "shape",
              name: `${name} tick`,
              props: {
                geometry: { kind: "path", d: tickPath },
                ...sized(tick, tick),
                fills: [{ kind: "solid", color: { var: onInk } }],
              },
            },
          ],
        }
      const figure = textLayer(
        { name, text: String(step), emphasis: "default", align: "center" },
        {
          style: size === "small" ? "bigNumber" : words,
          figures: "tabular",
          alignV: "center",
          color: { var: stepState === "current" ? onInk : stepInks.number[emphasis] },
          ...(size === "small" ? { size: number } : {}),
          ...(stepState === "current" ? { bold: true } : {}),
        },
      )
      const written = figure.props?.text
      if (typeof written !== "object") throw new Error("status-mark: its step number draws as text")
      return {
        ...figure,
        props: {
          ...figure.props,
          ...sized(number, number),
          radius,
          ...(stepState === "current" ? { fills: [ink("current")] } : outline),
          text: {
            ...written,
            ...(size === "small" ? { fontRole: "body" } : {}),
            resize: "fixed",
            wrap: "none",
            padding: noPadding,
          },
        },
      }
    }
    const { sizes, weight, gap, radius, ink, fills, faded } = settings
    const scale = size === "small" ? kit.number(sizes.small) / kit.number(sizes.regular) : 1
    const scaled = (value: Named) => (scale === 1 ? value : kit.number(value) * scale)
    const glyph = emphasis === "muted" ? fills[state] : ink
    const length = scaled(settings.length)
    const arm = scaled(settings.arm)
    const tall = scaled(settings.tall)
    const glyphs = {
      positive: [
        stroke("Top", weight, arm, glyph),
        stroke("Across", length, weight, glyph),
        stroke("Foot", weight, arm, glyph),
      ],
      caution: [stroke("Stem", weight, tall, glyph), stroke("Dot", weight, weight, glyph, true)],
      negative: [stroke("Across", length, weight, glyph)],
      neutral: [stroke("Upper", length, weight, glyph), stroke("Lower", length, weight, glyph)],
    }
    const disc = {
      type: "frame",
      name,
      props: {
        box: originBox(sizes[size], sizes[size]),
        sizing: { w: "fixed", h: "fixed" },
        radius,
        fills: [{ kind: "solid", color: fills[state], ...(emphasis === "muted" ? { opacity: faded } : {}) }],
        layout: {
          mode: "column",
          gap: state === "positive" ? 0 : gap,
          padding: noPadding,
          align: "center-center",
        },
      },
      children: glyphs[state],
    } satisfies TemplateNode
    if (emphasis !== "emphasised") return disc
    const side = kit.number(sizes[size])
    const inset = kit.number(weight) + kit.number(gap)
    const outer = side + 2 * inset
    return {
      type: "frame",
      name,
      props: { box: originBox(outer, outer), sizing: { w: "fixed", h: "fixed" } },
      children: [
        {
          type: "shape",
          name: `${name} ring`,
          props: {
            geometry: { kind: "ellipse" },
            absolute: true,
            box: originBox(outer, outer),
            sizing: { w: "fixed", h: "fixed" },
            strokes: [{ kind: "solid", color: fills[state] }],
            stroke: { weight, align: "inside", dash: "solid" },
          },
        },
        {
          ...disc,
          name: `${name} disc`,
          props: {
            ...disc.props,
            absolute: true,
            box: { ...originBox(side, side), x: inset, y: inset },
          },
        },
      ],
    }
  },
})
