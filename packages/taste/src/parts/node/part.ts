import { choice, emphasis, emphases, text } from "../../tree/index.js"
import { type TemplateNode, noPadding, originBox } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { pathColor } from "../line-layer.js"
import { aligns, textAfter, textLayer } from "../text-layer.js"
import { cardLayer } from "../card-layer.js"
import { iconLayer } from "../icon-layer.js"
import { panelLayer } from "../panel-layer.js"
import { nodeDetailText } from "../node-detail-text.js"
import { tones, nodeWords } from "../node-words.js"
import { categories, serviceTile, tileSizes } from "./service-tile.js"

export const flowTones = ["accent1", "accent2", "accent3", "accent4", "accent5", "accent6"] as const

export const kinds = ["step", "decision", "start", "end"] as const

const outlines = ["solid", "dashed"] as const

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
    tone: choice([...tones, "plain", "soft", "flow"], "quiet"),
    flowTone: choice(flowTones, "accent1"),
    kind: choice(kinds, "step"),
    outline: choice(outlines, "solid"),
    size: choice(["regular", "small", "detail", "participant"], "regular"),
    inset: choice(["default", "compact"], "default"),
    align: choice(aligns, "left"),
    context: text(""),
    type: text(""),
    technology: text(""),
    does: text(""),
    detail: choice(["description", "duration", "service", "symbol", "compact-symbol"], "description"),
    textPart: choice(["node", "label"], "node"),
    detailPart: choice(["text", "tag", "value-label"], "text"),
    treatment: choice(["shape", "card", "panel", "tile", "service"], "shape"),
    icon: text(""),
    category: choice(categories, "execution"),
    tile: choice(tileSizes, "spacious"),
    only: choice(["all", "tile"], "all"),
  },
  variants: [...emphases, ...kinds],
  settings: {
    fills: {
      quiet: "background2",
      light: lightNode.color,
      soft: lightNode.color,
      plain: "background",
    },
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
    participant: {
      height: "{part.node.participant.height}",
      inset: "{part.node.participant.inset}",
      radius: "{part.node.participant.radius}",
    },
    card: { fill: "background2", outline: "accent1", weight: "{part.node.card.weight}" },
    service: {
      icon: "{part.node.icon}",
      symbol: "{part.node.symbol}",
      title: "{part.node.title}",
      radius: "{part.node.service.radius}",
      outline: "{part.node.service.outline}",
      selected: "{part.node.service.selected}",
      disc: "{part.node.service.disc}",
      tileInset: "{part.node.service.tileInset}",
      gap: "{part.node.icon.gap}",
      stroke: "{part.node.icon.weight}",
    },
    tile: {
      sides: {
        spacious: "{part.node.tile.spacious}",
        hub: "{part.node.tile.hub}",
        compact: "{part.node.tile.compact}",
        row: "{part.node.tile.row}",
      },
      names: {
        spacious: "{part.node.tile.name}",
        hub: "{part.node.tile.name}",
        compact: "{part.node.tile.name.compact}",
        row: "{part.node.tile.name.compact}",
      },
      gaps: { spacious: "{part.node.tile.gap}", row: "{part.node.tile.gap.row}" },
      weight: "{part.node.tile.weight}",
      radius: "{part.node.tile.radius}",
      hued: "{part.node.tile.hued}",
      bare: "{part.node.tile.bare}",
      symbol: "{part.node.tile.symbol}",
      pack: "{part.node.tile.pack}",
      symbolWeight: "{part.node.tile.symbolWeight}",
      states: {
        path: {
          fill: "{part.node.tile.path.fill}",
          fillOpacity: "{part.node.tile.path.fillOpacity}",
          stroke: "{part.node.tile.path.fill}",
          strokeOpacity: "{part.node.tile.path.strokeOpacity}",
          symbol: "{part.node.tile.path.symbol}",
        },
        ordinary: {
          fill: "{part.node.tile.ordinary.fill}",
          fillOpacity: "{part.node.tile.ordinary.fillOpacity}",
          stroke: "{part.node.tile.ordinary.stroke}",
          strokeOpacity: "{part.node.tile.ordinary.strokeOpacity}",
          symbol: "{part.node.tile.ordinary.symbol}",
        },
        offline: {
          fill: "{part.node.tile.offline.fill}",
          fillOpacity: "{part.node.tile.offline.fillOpacity}",
          stroke: "{part.node.tile.offline.stroke}",
          strokeOpacity: "{part.node.tile.offline.strokeOpacity}",
          symbol: "{part.node.tile.offline.symbol}",
        },
      },
    },
    panel: {
      inset: "{part.node.panel.inset}",
      gap: "{part.node.panel.gap}",
      radius: "{part.node.panel.radius}",
      weight: "{part.node.panel.weight}",
    },
  },
  build: (
    {
      size,
      inset,
      tone,
      flowTone,
      kind,
      outline: line,
      emphasis,
      weight: inkWeight,
      context,
      type,
      technology,
      does,
      detail: detailKind,
      detailPart,
      treatment,
      icon,
      category,
      tile: tileSize,
      only,
      ...words
    },
    {
      fills,
      light,
      soft,
      outline,
      weight,
      border,
      borders,
      shapes,
      insets,
      compactInset,
      styles,
      participant,
      card,
      panel,
      service,
      tile: tileLook,
    },
    content,
    kit,
  ) => {
    if (treatment === "service")
      return serviceTile(
        {
          name: words.name,
          title: words.text === "" ? words.name : words.text,
          role: does,
          technology,
          icon,
          emphasis,
          category,
          size: tileSize,
        },
        tileLook,
        kit,
        only,
      )
    if (tone === "flow")
      return {
        type: "shape",
        name: words.name,
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "fill", h: "fill" },
          radius: 0,
          fills: [{ kind: "solid", color: { var: flowTone } }],
        },
      }
    if (treatment === "card") return cardLayer({ name: words.name, emphasis }, card, content)
    if (treatment === "panel")
      return panelLayer({ name: words.name, title: words.text, emphasis, density: "compact" }, panel, content)
    if (size === "participant") {
      const { name, text } = words
      const { height, inset, radius } = participant
      const focused = emphasis === "emphasised"
      return {
        type: "frame",
        name,
        props: {
          radius,
          fills: [{ kind: "solid", color: { var: focused ? "accent1" : "background2" } }],
          box: originBox(0, height),
          sizing: { w: "fill", h: "fixed" },
          layout: { mode: "column", gap: 0, padding: noPadding, align: "center-center" },
        },
        children: [
          textLayer(
            { name: `${name} label`, text, align: "center", emphasis: emphasis === "muted" ? "muted" : "default" },
            { style: "label", bold: true, inset, color: { var: focused ? "background" : "text" } },
          ),
        ],
      }
    }
    const symbol = detailKind === "symbol" || detailKind === "compact-symbol"
    const large = detailKind === "symbol"
    const serviceDetail = detailKind === "service" || symbol
    const tiled = treatment === "tile"
    const kindOf = [type, technology].filter(Boolean).join(serviceDetail ? ", " : ": ")
    const separate = !serviceDetail && detailPart !== "text" && does.trim() !== ""
    const detail = [serviceDetail || kindOf === "" ? "" : `[${kindOf}]`, separate ? "" : does].filter(
      (each) => each !== "",
    )
    const plain = context === "" && detail.length === 0 && !separate
    const said = plain ? words : { ...words, text: nodeWords({ text: words.text, context, detail }) }
    const step = kind === "step"
    const ink = emphasis === "muted" ? "muted" : "default"
    const bold = plain && inkWeight === "default"
    const padding = inset === "compact" ? compactInset : insets[size]
    const layer =
      detailKind === "duration"
        ? nodeDetailText({ ...said, emphasis: ink }, inset === "compact" ? compactInset : insets.detail)
        : textLayer({ ...said, emphasis: ink }, { style: styles[size], bold })
    const last = serviceDetail ? kindOf : separate ? does : ""
    const detailLayer =
      last === ""
        ? undefined
        : textLayer(
            {
              name: `${words.name} detail`,
              text: last,
              emphasis: serviceDetail && tone !== "light" ? "muted" : ink,
              align: words.align,
            },
            { style: "caption" },
          )
    const titleText = layer.props?.text
    const detailText = detailLayer?.props?.text
    if (typeof titleText !== "object") throw new Error("node: its name draws as text")
    const title =
      large || (symbol && !tiled && emphasis === "emphasised")
        ? {
            ...titleText,
            spans: titleText.spans.map((span, at) => (at === 0 ? { ...span, size: service.title } : span)),
          }
        : titleText
    const written = typeof detailText === "object" ? textAfter(title, detailText) : title
    const dashed = line === "dashed"
    const ringed =
      emphasis === "emphasised"
        ? serviceDetail
          ? { color: pathColor, weight: service.selected }
          : { color: outline, weight }
        : serviceDetail
          ? { color: border, weight: service.outline }
          : !step
            ? { color: border, weight: borders[kind] }
            : dashed
              ? { color: border, weight: borders.dashed }
              : undefined
    const shaped: TemplateNode = {
      ...layer,
      props: {
        ...layer.props,
        ...(serviceDetail ? { radius: service.radius } : {}),
        text: {
          ...written,
          alignV: "center",
          ...(step && detailKind !== "duration" ? { padding: { t: padding, r: padding, b: padding, l: padding } } : {}),
        },
        ...(step ? {} : { geometry: shapes[kind] }),
        fills: serviceDetail
          ? []
          : [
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
    return icon === "" || !step
      ? shaped
      : serviceCard(
          shaped,
          icon,
          padding,
          large ? { ...service, icon: service.symbol } : service,
          serviceDetail && words.align === "left",
          symbol && emphasis === "emphasised",
          tiled ? (large ? service.tileInset : padding) : undefined,
        )
  },
})

function serviceCard(
  shaped: TemplateNode,
  icon: string,
  padding: number | `{${string}}`,
  {
    icon: side,
    gap,
    stroke,
    selected,
    disc,
  }: { disc: `{${string}}`; selected: `{${string}}`; icon: `{${string}}`; gap: `{${string}}`; stroke: `{${string}}` },
  beside: boolean,
  accent: boolean,
  tileInset: typeof padding | undefined,
): TemplateNode {
  const { text: words, fills, strokes, stroke: edge, radius } = shaped.props ?? {}
  if (typeof words !== "object") throw new Error("node: its name draws as text")
  const name = shaped.name ?? "Node"
  const reverse = accent && tileInset !== undefined
  const mark = iconLayer(`${name} icon`, icon, {
    side,
    weight: accent ? selected : stroke,
    color: reverse ? "background" : accent ? pathColor : "text",
  })
  const paint = {
    ...(radius === undefined ? {} : { radius }),
    ...(fills === undefined ? {} : { fills }),
    ...(strokes === undefined ? {} : { strokes }),
    ...(edge === undefined ? {} : { stroke: edge }),
  }
  const tile: TemplateNode =
    tileInset === undefined
      ? mark
      : {
          type: "frame",
          name,
          props: {
            ...paint,
            radius: disc,
            ...(reverse ? { fills: [{ kind: "solid", color: { var: "text" } }], strokes: [] } : {}),
            sizing: { w: "hug", h: "hug" },
            layout: {
              mode: "column",
              align: "center-center",
              gap: 0,
              padding: { l: tileInset, t: tileInset, b: tileInset, r: tileInset },
            },
          },
          children: [mark],
        }
  return {
    type: "frame",
    name: tileInset ? `${name} component` : name,
    props: {
      ...(tileInset ? {} : paint),
      layout: {
        mode: beside ? "row" : "column",
        gap,
        padding: { t: tileInset ? 0 : padding, r: padding, b: tileInset ? 0 : padding, l: padding },
        align: beside ? "center-left" : "top-center",
      },
    },
    children: [
      tile,
      {
        type: "shape",
        name: `${name} words`,
        props: {
          geometry: { kind: "rect" },
          sizing: { w: "fill", h: "hug" },
          text: { ...words, alignV: "top", padding: noPadding },
        },
      },
    ],
  }
}
