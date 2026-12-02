import { choice, emphasis, emphases, text } from "../block-props.js"
import { definePart } from "./define-part.js"
import { aligns, textLayer } from "./text-layer.js"

export const tones = ["quiet", "light"] as const
export const kinds = ["step", "decision", "start", "end"] as const
export const outlines = ["solid", "dashed"] as const

export const lightNode = { color: "accent1", opacity: "{part.node.done}", weight: "{part.node.weight}" } as const

export const node = definePart({
  name: "node",
  group: "container",
  tier: "simple",
  props: {
    name: text("Node"),
    text: text(""),
    emphasis,
    weight: choice(["default", "regular"], "default"),
    tone: choice([...tones, "plain", "soft"], "quiet"),
    kind: choice(kinds, "step"),
    outline: choice(outlines, "solid"),
    size: choice(["regular", "small", "detail"], "regular"),
    inset: choice(["default", "compact"], "default"),
    align: choice(aligns, "left"),
    context: text(""),
    type: text(""),
    technology: text(""),
    does: text(""),
    detail: choice(["description", "duration"], "description"),
  },
  variants: [...emphases, ...kinds],
  settings: {
    fills: { quiet: "background2", light: lightNode.color, soft: lightNode.color, plain: "background" },
    light: lightNode.opacity,
    soft: "{part.node.soft}",
    outline: lightNode.color,
    weight: lightNode.weight,
    border: "text2",
    borders: {
      decision: "{part.node.border.decision}",
      start: "{part.node.border.start}",
      end: "{part.node.border.end}",
      dashed: "{part.node.border.dashed}",
    },
    shapes: {
      decision: { kind: "preset", name: "flowChartDecision" },
      start: { kind: "ellipse" },
      end: { kind: "ellipse" },
    },
    insets: {
      regular: "{part.node.inset}",
      small: "{part.node.inset}",
      detail: "{part.node.inset.detail}",
    },
    compactInset: "{part.node.inset.compact}",
    styles: { regular: "body", small: "body2", detail: "caption" },
  },
  build: (
    {
      size,
      inset,
      tone,
      kind,
      outline: line,
      emphasis,
      weight: inkWeight,
      context,
      type,
      technology,
      does,
      detail: detailKind,
      ...words
    },
    { fills, light, soft, outline, weight, border, borders, shapes, insets, compactInset, styles },
    _content,
    kit,
  ) => {
    const kindOf = [type, technology].filter((each) => each !== "").join(": ")
    const detail = [kindOf === "" ? "" : `[${kindOf}]`, does].filter((each) => each !== "")
    const plain = context === "" && detail.length === 0
    const said = plain
      ? words
      : { ...words, text: [context, `**${words.text}**`, ...detail].filter((each) => each !== "").join("\n") }
    const step = kind === "step"
    const display = { ...said, emphasis: emphasis === "muted" ? "muted" : "default" } as const
    const layer =
      detailKind === "duration"
        ? kit.part("value-label", {
            ...display,
            treatment: inset === "compact" ? "compact-node-detail" : "node-detail",
          })
        : textLayer(display, {
            style: styles[size],
            bold: plain && inkWeight === "default",
            alignV: "center",
            ...(step ? { inset: inset === "compact" ? compactInset : insets[size] } : {}),
          })
    const dashed = line === "dashed"
    const ringed =
      emphasis === "emphasised"
        ? { color: outline, weight }
        : !step
          ? { color: border, weight: borders[kind] }
          : dashed
            ? { color: border, weight: borders.dashed }
            : undefined
    return {
      ...layer,
      props: {
        ...layer.props,
        ...(step ? {} : { geometry: shapes[kind] }),
        fills: [
          {
            kind: "solid",
            color: { var: fills[tone] },
            ...(tone === "light" ? { opacity: light } : tone === "soft" ? { opacity: soft } : {}),
          },
        ],
        strokes: ringed === undefined ? [] : [{ kind: "solid", color: { var: ringed.color } }],
        stroke: { weight: ringed?.weight ?? weight, align: "inside", dash: dashed ? "dash" : "solid" },
      },
    }
  },
})
