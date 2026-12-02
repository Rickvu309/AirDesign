import { BlockPropertyError, filled, items, keysOf, text, type Point, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import type { Child } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { gridOf, none, ruledRows, stacked } from "./table.js"

const rules = counts({ phases: 5, actions: 3 })
const advice =
  "Split by actor or scenario. Use an overview and a second slide for a detailed phase, or a swimlane flow for hand-offs."
const scaleRows = counts({ feeling: 2, worse: 4 })
const feelingLevels = {
  low: "{layout.region.journeyMap.lowFeeling}",
  neutral: "{layout.region.journeyMap.neutralFeeling}",
  high: "{layout.region.journeyMap.highFeeling}",
} as const
const unknown = "Not yet researched"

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
  need: "explain",
  purpose: "Show where one actor encounters friction in an experience.",
  guidance:
    "Name one actor and one scenario. Give two to five phases in time order. Separate up to three actions per phase with newlines. Use one thought in the actor’s words, quoted only if you have an exact quote. Give feeling as low, neutral or high with a concrete reason. Leave feeling empty where it is unresearched. Tie each opportunity to the problem shown in its phase.",
  layout: "grid",
  minimum: { w: "{sizing.journeyMap.minimum.w}", h: "{sizing.journeyMap.minimum.h}" },
  advice,
  props: {
    title: text("The file list stalls applicants", "where this actor has the most friction"),
    actor: filled("Small-business owner", "one actor in one line of text"),
    scenario: filled("applying for a grant", "one scenario in one line of text, such as applying for a grant"),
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
        { phase: "Apply online", actions: "Uploads the files\nSends the form", thought: "Did they get my form?" },
        {
          phase: "See award",
          actions: "Opens the email\nReads award",
          thought: "Now I can order stock.",
          feeling: "high",
          reason: "Grant awarded",
        },
      ],
      { min: 2, max: rules.phases },
      ["actions", "thought", "feeling", "reason", "opportunity"],
      advice,
    ),
  },
  variants: [],
  build: ({ title, actor, scenario, phases }, kit) => {
    const names = keysOf(phases.map(({ phase }) => phase))
    const given = phases.map(({ phase, actions, thought, feeling, reason, opportunity }, col) => {
      const entries =
        actions
          ?.split("\n")
          .map((action) => action.trim())
          .filter(Boolean) ?? []
      const position = feelingOf(feeling?.trim())
      const level = position === null ? null : kit.number(position)
      if (phase.trim() === "" || entries.length > rules.actions)
        throw new BlockPropertyError(
          "phases",
          `journey-map: give a name and up to three actions for each phase. ${advice}`,
        )
      if (level !== null && !reason?.trim())
        throw new BlockPropertyError(
          "phases",
          `journey-map: give the reason for feeling in ${phase}, or leave an unresearched feeling empty.`,
        )
      return {
        key: names[col]!,
        phase,
        entries,
        thought: thought?.trim() || unknown,
        level,
        reason: reason?.trim() ?? "",
        opportunity: opportunity?.trim() ?? "",
      }
    })
    const low = Math.min(...given.flatMap(({ level }) => (level === null ? [] : [level])))
    const high = Math.max(...given.flatMap(({ level }) => (level === null ? [] : [level])))
    const columns = [
      { fr: "{layout.region.journeyMap.laneShare}" },
      ...given.map(() => ({ fr: "{layout.region.journeyMap.phaseShare}" }) as const),
    ] as const
    const grid = gridOf(columns, 0, (kind) => ({
      ...none,
      t: kind === "head" ? 0 : "{space.025}",
      b: "{space.025}",
    }))
    const cell = (name: string, col: number, children: readonly Child[]): Child => ({
      type: "frame",
      name,
      props: {
        cell: { row: 0, col },
        sizing: { w: "fill", h: "hug" },
        layout: {
          mode: "column",
          gap: "{space.025}",
          padding: { ...none, r: "{space.100}", l: col === 0 ? 0 : "{space.100}" },
          align: "top-left",
        },
      },
      children,
    })
    const label = (name: string, words: string, muted = false) =>
      kit.part("label", { name, text: words, size: "caption", emphasis: muted ? "muted" : "default" })
    const lane = (name: string) => cell(`Lane: ${name}`, 0, [label(name, `**${name}**`, true)])
    const band = (field: string, render: (phase: (typeof given)[number]) => readonly Child[]) => [
      lane(field),
      ...given.map((phase, col) => cell(`${field}: ${phase.key}`, col + 1, render(phase))),
    ]
    const middle = (col: number) => col + fixedFacts.half
    const track = given.map(({ level }, col): Point | null =>
      level === null ? null : [middle(col) / given.length, 1 - level],
    )
    const hasLine = track.some((point, col) => point !== null && col > 0 && track[col - 1] !== null)
    const curve: Child = {
      type: "frame",
      name: "Feeling plot",
      props: {
        cell: { row: 0, col: 1, colSpan: given.length },
        box: { x: 0, y: 0, w: 0, h: "{sizing.journeyMap.feeling}", rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fill", h: "fixed" },
        layout: {
          mode: "plot",
          padding: none,
          x: { kind: "linear", min: 0, max: given.length },
          y: { kind: "linear", min: 0, max: 1 },
        },
      },
      children: [
        ...(hasLine
          ? [kit.part("line", { name: "Feeling line", points: track }, { plot: { x: [0, given.length], y: [0, 1] } })]
          : []),
        ...given.flatMap(({ level, key }, col) =>
          level === null ? [] : [kit.part("point", { name: `Point: ${key}` }, { plot: { x: middle(col), y: level } })],
        ),
      ],
    }
    const scale: Child = {
      type: "frame",
      name: "Feeling scale",
      props: {
        cell: { row: 0, col: 0 },
        box: { x: 0, y: 0, w: 0, h: "{sizing.journeyMap.feeling}", rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fill", h: "fixed" },
        layout: {
          mode: "grid",
          columns: [{ fr: 1 }],
          rows: ["hug", { fr: 1 }, "hug", { fr: 1 }, "hug"],
          gap: 0,
          padding: none,
        },
      },
      children: [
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
    }
    const actions = band("Actions", ({ key, entries }) =>
      entries.length === 0
        ? [label(`Unknown actions: ${key}`, unknown, true)]
        : entries.map((words, at) => label(`Action: ${key} ${String(at + 1)}`, words)),
    )
    const thoughts = band("Thoughts", ({ key, thought }) => [label(`Thought: ${key}`, thought, thought === unknown)])
    const lowFeeling = kit.number(feelingLevels.low)
    const evidence = given.map(({ key, level, reason }, col) =>
      cell(`Feeling note: ${key}`, col + 1, [
        label(
          `Evidence: ${key}`,
          level === null
            ? unknown
            : level === low && (low < high || level === lowFeeling)
              ? `**Low point** · ${reason}`
              : reason,
          level === null,
        ),
      ]),
    )
    const opportunities = band("Improve", ({ key, opportunity }) =>
      opportunity === "" ? [] : [label(`Improve: ${key}`, opportunity)],
    )
    const hasOpportunity = given.some(({ opportunity }) => opportunity !== "")
    return {
      type: "frame",
      name: "Journey map",
      props: {
        box: {
          x: 0,
          y: 0,
          w: "{layout.region.body.w}",
          h: "{sizing.journeyMap.minimum.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: none, align: "top-left" },
      },
      children: [
        {
          type: "frame",
          name: "Journey heading",
          props: { sizing: { w: "fill", h: "hug" }, layout: stacked },
          children: [
            ...(title.trim() === "" ? [] : [kit.part("label", { name: "Title", text: `**${title}**`, size: "minor" })]),
            kit.part("label", {
              name: "Actor and scenario",
              text: `${actor} ${scenario}`,
              size: "caption",
              emphasis: "muted",
            }),
          ],
        },
        ...ruledRows(kit, {
          header: given.map(({ phase, key }, col) =>
            cell(`Phase: ${key}`, col + 1, [kit.part("cell", { name: "Phase heading", text: phase, weight: "bold" })]),
          ),
          body: [
            actions,
            thoughts,
            [scale, curve],
            [lane("Why"), ...evidence],
            ...(hasOpportunity ? [opportunities] : []),
          ],
          rowNames: [
            "Actions",
            "Thoughts",
            "Feeling",
            "Feeling evidence",
            ...(hasOpportunity ? ["Opportunities"] : []),
          ],
          total: false,
          grid,
        }),
      ],
    }
  },
})
