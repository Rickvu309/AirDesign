import {
  pastMost,
  advise,
  BlockPropertyError,
  choice,
  filled,
  items,
  keysOf,
  quote,
  text,
  type Point,
  counts,
} from "../../../tree/index.js"
import { fixedFacts, drawBlock, noPadding, rowFrame } from "../../../tree/index.js"
import { type Child, columnFrame, gridFrame, originBox, plotFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { journeyRows, emotionPath } from "./drawing.js"

const rules = counts({ fewest: 2, phases: 5, actions: 3 })
const advice =
  "Split by actor or scenario. Use an overview and a second slide for a detailed phase, or a swimlane flow for hand-offs."
const scaleRows = counts({ feeling: 2, worse: 4 })
const feelingLevels = {
  low: "{layout.region.journeyMap.lowFeeling}",
  neutral: "{layout.region.journeyMap.neutralFeeling}",
  high: "{layout.region.journeyMap.highFeeling}",
} as const

function feelingOf(value: string | undefined) {
  switch (value) {
    case undefined:
    case "":
      return null
    case "low":
    case "neutral":
    case "high":
      return feelingLevels[value]
    default:
      throw new BlockPropertyError(
        "phases",
        "journey-map: give each feeling as low, neutral, high or empty when unknown.",
      )
  }
}

export const journeyMap = defineBlock({
  name: "journey-map",
  evidence: ["Roles and handoffs in a workflow or experience"],
  purpose: "Show where one actor encounters friction in an experience.",
  guidance:
    "Name one actor and one scenario. Give two to five phases in time order. Separate up to three actions per phase with newlines. Use one thought in the actor’s words, quoted only if you have an exact quote. Give feeling as low, neutral or high with a concrete reason. Leave feeling, actions or thought empty where it is unresearched: the block draws nothing there and breaks the feeling line. Add a goal if known. Tie each opportunity to the problem in its phase and name its owner if known.",
  layout: "grid",
  minimum: { w: "{sizing.journeyMap.minimum.w}", h: "{sizing.journeyMap.minimum.h}" },
  fills: "margins",
  fitWidth: true,
  fitHeight: true,
  advice,
  savedDefaults: { numbering: "none" },
  props: {
    numbering: choice(["continuous", "none"], "continuous"),
    title: text("The file list stalls applicants", "where this actor has the most friction"),
    actor: filled("Small-business owner", "one actor in one line of text"),
    scenario: filled("applying for a grant", "one scenario in one line of text, such as applying for a grant"),
    goal: text("", "what the actor wants to achieve, if known"),
    phases: items(
      ["phase"],
      [
        {
          phase: "Find grants",
          actions: "Searches city site\nChecks dates",
          thought: "There’s time to apply.",
          feeling: "high",
          reason: "Deadline is clear",
        },
        {
          phase: "Qualify",
          actions: "Reads the rules\nChecks last year’s sales",
          thought: "Does my shop qualify?",
          feeling: "neutral",
          reason: "Threshold is unclear",
          opportunity: "Add a sales example",
        },
        {
          phase: "Get files",
          actions: "Finds tax records\nScans the lease",
          thought: "Which files do they mean?",
          feeling: "low",
          reason: "File list is unclear",
          opportunity: "Name the files",
        },
        {
          phase: "Apply online",
          actions: "Uploads the files\nSends the form",
          thought: "Did they get my form?",
          feeling: "neutral",
          reason: "No receipt arrives",
        },
        {
          phase: "See award",
          actions: "Opens the email\nReads award",
          thought: "Now I can order stock.",
          feeling: "high",
          reason: "Grant awarded",
        },
      ],
      { min: rules.fewest, max: rules.phases, deferMax: true, least: 1 },
      ["actions", "thought", "feeling", "reason", "opportunity", "owner"],
      advice,
    ),
  },
  variants: [],
  build: ({ title, actor, scenario, goal, phases, numbering }, kit, _form, width, height) => {
    if (phases.length < rules.fewest)
      advise("phases", "block-count", "one phase shows no journey. Add the phases before and after it.")
    pastMost("phases", phases.length, rules.phases, { things: "phases", reads: "a journey map", fix: advice })
    const names = keysOf(phases.map(({ phase }) => phase))
    const given = phases.map(({ phase, actions, thought, feeling, reason, opportunity, owner }, col) => {
      const entries =
        actions
          ?.split("\n")
          .map((action) => action.trim())
          .filter(Boolean) ?? []
      const position = feelingOf(feeling?.trim())
      const level = position === null ? null : kit.number(position)
      if (phase.trim() === "") throw new BlockPropertyError("phases", "journey-map: name every phase.")
      pastMost("phases", entries.length, rules.actions, {
        things: `actions in ${quote(phase)}`,
        reads: "a phase",
        fix: advice,
      })
      if (level !== null && !reason?.trim())
        throw new BlockPropertyError(
          "phases",
          `journey-map: give the reason for feeling in ${phase}, or leave an unresearched feeling empty.`,
        )
      if (owner?.trim() && !opportunity?.trim())
        throw new BlockPropertyError("phases", `journey-map: give the opportunity that ${owner} owns in ${phase}.`)
      return {
        owner: owner?.trim() ?? "",
        key: names[col]!,
        phase,
        entries,
        thought: thought?.trim() ?? "",
        level,
        reason: reason?.trim() ?? "",
        opportunity: opportunity?.trim() ?? "",
      }
    })
    const levels = given.flatMap(({ level }) => (level === null ? [] : [level]))
    const low = Math.min(...levels)
    const high = Math.max(...levels)
    const hasFeelings = levels.length > 0
    const hasThoughts = given.some(({ thought }) => thought !== "")
    const hasActions = given.some(({ entries }) => entries.length > 0)
    const lowest = (level: number) => level === low && (low < high || level === kit.number(feelingLevels.low))
    const least = kit.number("{sizing.journeyMap.minimum.h}")
    const grow = height !== undefined && height >= least
    const body = kit.number("{layout.region.body.w}")
    const span =
      width === undefined || width === body
        ? "{layout.region.body.w}"
        : Math.max(width, kit.number("{sizing.journeyMap.minimum.w}"))
    const compact = (width ?? body) < kit.number("{layout.region.journeyMap.compactBelow}")
    const roomy = (height ?? least) >= least + kit.number("{size.120}")
    const feelingHeight = compact ? "{sizing.journeyMap.compact.feeling}" : "{sizing.journeyMap.feeling}"
    const feelingSizing = { w: "fill", h: grow ? "fill" : "fixed" } as const
    const lows = given.map(({ level }) => level !== null && lowest(level))
    const { row, cell, lane, step } = journeyRows(kit, lows, {
      compact,
      roomy,
      hasFeelings,
      divider: "{part.journey-map.divider}",
    })
    const middle = (col: number) => col + fixedFacts.half
    const track = given.map(({ level }, col): Point | null =>
      level === null ? null : [middle(col) / given.length, 1 - level],
    )
    const hasLine = track.some((point, col) => point !== null && col > 0 && track[col - 1] !== null)
    const curve: Child = plotFrame(
      "Feeling plot",
      {
        cell: { row: 0, col: 1, colSpan: given.length },
        box: originBox(0, feelingHeight),
        sizing: feelingSizing,
        padding: noPadding,
        x: { kind: "linear", min: 0, max: given.length },
        y: { kind: "linear", min: 0, max: 1 },
      },
      [
        ...lows.flatMap((focus, col) =>
          focus
            ? [
                drawBlock({
                  type: "shape",
                  name: `Feeling band: ${given[col]!.key}`,
                  props: {
                    geometry: { kind: "rect" },
                    plot: { x: [col, col + 1], y: [0, 1] },
                    fills: [{ kind: "solid", color: "{color.surface.raised}" }],
                  },
                }),
              ]
            : [],
        ),
        ...(hasLine
          ? [
              drawBlock({
                type: "shape",
                name: "Feeling line",
                props: {
                  plot: { x: [0, given.length], y: [0, 1] },
                  geometry: { kind: "path", d: emotionPath(track) },
                  fills: [],
                  strokes: [{ kind: "solid", color: "{color.text.default}" }],
                  stroke: { weight: "{stroke.heavy}", align: "center", dash: "solid" },
                },
              }),
            ]
          : []),
        ...given.flatMap(({ level, key }, col) =>
          level === null
            ? []
            : [
                kit.part(
                  "point",
                  {
                    name: `Point: ${key}`,
                    tone: lows[col] ? "accent" : "ink",
                  },
                  { plot: { x: middle(col), y: level } },
                ),
              ],
        ),
      ],
    )
    const scale: Child = gridFrame(
      "Feeling scale",
      {
        cell: { row: 0, col: 0 },
        box: originBox(0, feelingHeight),
        sizing: feelingSizing,
        columns: [{ fr: 1 }],
        rows: ["hug", { fr: 1 }, "hug", { fr: 1 }, "hug"],
        padding: { ...noPadding, r: "{space.150}" },
      },
      [
        kit.part("label", { name: "Better", text: "Better", size: "caption", emphasis: "muted", align: "right" }),
        kit.part(
          "label",
          { name: "Feeling", text: "**Feeling**", size: "caption", emphasis: "muted" },
          { cell: { row: scaleRows.feeling, col: 0 } },
        ),
        kit.part(
          "label",
          { name: "Worse", text: "Worse", size: "caption", emphasis: "muted", align: "right" },
          { cell: { row: scaleRows.worse, col: 0 } },
        ),
      ],
    )
    let number = 0
    const actions = given.map(({ key, entries }, col) =>
      cell(
        `Actions: ${key}`,
        col,
        entries.map((words, at) => {
          number += 1
          const name = `Action: ${key} ${String(at + 1)}`
          const action = kit.part("label", {
            name,
            text: words,
            size: roomy && !compact ? "body2" : "caption",
          })
          return numbering === "none" ? action : step(key, number, action, lows[col]!)
        }),
      ),
    )
    const thoughts = given.map(({ key, thought }, col) =>
      cell(
        `Thoughts: ${key}`,
        col,
        thought
          ? [
              kit.part("label", {
                name: `Thought: ${key}`,
                text: thought,
                size: roomy && !compact ? "body2" : "caption",
                emphasis: "muted",
                align: "center",
              }),
            ]
          : [],
      ),
    )
    const evidence = given.map(({ key, level, reason }, col) =>
      cell(
        `Feeling note: ${key}`,
        col,
        level === null
          ? []
          : [
              ...(lows[col]
                ? [
                    kit.part("label", {
                      name: `Minimum: ${key}`,
                      text: "Low point",
                      align: "center",
                      size: "caption",
                      emphasis: "emphasised",
                    }),
                  ]
                : []),
              kit.part("label", {
                name: `Evidence: ${key}`,
                text: reason,
                align: "center",
                size: "caption",
                weight: lows[col] ? "bold" : "regular",
              }),
            ],
        "reason",
      ),
    )
    const opportunities = given.map(({ key, opportunity, owner }, col) =>
      cell(
        `Improve: ${key}`,
        col,
        [
          ...(opportunity
            ? [
                kit.part("label", {
                  name: `Improve: ${key}`,
                  text: opportunity,
                  align: "center",
                  size: "caption",
                  weight: "bold",
                }),
              ]
            : []),
          ...(owner
            ? [
                kit.part("label", {
                  name: `Owner: ${key}`,
                  text: owner,
                  align: "center",
                  size: "caption",
                  emphasis: "muted",
                }),
              ]
            : []),
        ],
        "footer",
      ),
    )
    return columnFrame(
      "Journey map",
      {
        box: originBox(span, grow ? height : least),
        sizing: { w: "fixed", h: grow ? "fixed" : "hug" },
      },
      [
        rowFrame(
          "Journey heading",
          {
            sizing: { w: "fill", h: "hug" },
            align: "center-left",
            gap: "{space.200}",
            padding: { ...noPadding, b: roomy ? "{space.250}" : "{space.100}" },
          },
          [
            columnFrame("Context", { sizing: { w: "fill", h: "hug" }, gap: "{space.050}" }, [
              ...(title.trim() === ""
                ? []
                : [
                    kit.part("label", {
                      name: "Title",
                      text: title,
                      size: roomy ? "heading" : "subheading",
                      weight: "bold",
                    }),
                  ]),
              kit.part("label", {
                name: "Actor and scenario",
                text: `${actor} ${scenario}`,
                emphasis: title.trim() ? "muted" : "default",
                size: title.trim() ? "caption" : "subheading",
              }),
            ]),
            ...(goal.trim()
              ? [
                  columnFrame("Expectation", { sizing: { w: "fill", h: "hug" } }, [
                    kit.part("label", { name: "Goal heading", text: "Goal", weight: "bold", size: "caption" }),
                    kit.part("label", { name: "Goal", text: goal.trim(), size: "caption" }),
                  ]),
                ]
              : []),
          ],
        ),
        row(
          "Header",
          given.map(({ phase, key }, col) =>
            cell(
              `Phase: ${key}`,
              col,
              [
                kit.part("label", {
                  name: "Phase heading",
                  text: phase,
                  weight: "bold",
                  align: "center",
                  size: roomy && !compact ? "heading-compact" : "caption",
                }),
              ],
              "header",
            ),
          ),
        ),
        ...(hasActions ? [row("Actions", [lane("Actions"), ...actions], grow && !hasFeelings)] : []),
        ...(hasThoughts ? [row("Thoughts", [lane("Thoughts"), ...thoughts], grow && !hasFeelings)] : []),
        ...(hasFeelings
          ? [row("Feeling", [scale, curve], grow), row("Feeling evidence", [lane("Why"), ...evidence])]
          : []),
        ...(given.some(({ opportunity }) => opportunity !== "")
          ? [row("Opportunities", [lane("Improve"), ...opportunities])]
          : []),
      ],
    )
  },
})
