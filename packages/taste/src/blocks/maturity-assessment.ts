import { BlockPropertyError, filled, items, keysOf, list, counts } from "../block-props.js"
import { defineBlock } from "./define-block.js"
import { flat, scaleColumn } from "./scale-track.js"
import { type Column, gridOf, ruledRows } from "./table.js"

const rules = counts({ least: 2, most: 7, levels: 5 })
const advice = "Split by capability domain, or use maturity ladder to explain the model."
const levels = list(
  filled("Level"),
  ["Ad hoc", "Repeatable", "Standardized", "Monitored", "Adaptive"],
  rules.levels,
  `two to five named levels in ascending order. ${advice}`,
)

export const maturityAssessment = defineBlock({
  name: "maturity-assessment",
  need: "compare",
  purpose: "Compare current and target maturity by capability on one named ladder.",
  guidance:
    "Give two to seven capability rows. Current and target are one-based level numbers in text. An empty string records a missing status. Name the assessment model and snapshot period.",
  layout: "grid",
  minimum: { w: "{sizing.maturityAssessment.minimum.w}", h: "{sizing.maturityAssessment.minimum.h}" },
  props: {
    title: filled("Release checks have the farthest to go"),
    model: filled("Platform operations maturity model"),
    period: filled("Q3 2026 assessment · Q1 2027 targets"),
    levels,
    areas: items(
      ["name", "current", "target"],
      [
        { name: "Release checks", current: "1", target: "4" },
        { name: "Incident response", current: "3", target: "4" },
        { name: "Service ownership", current: "3", target: "3" },
        { name: "Access reviews", current: "2", target: "3" },
        { name: "Service monitoring", current: "4", target: "5" },
        { name: "Capacity planning", current: "2", target: "3" },
        { name: "Recovery drills", current: "2", target: "4" },
      ],
      { min: rules.least, max: rules.most },
      [],
      advice,
    ),
  },
  variants: [],
  build: ({ title, model, period, levels, areas }, kit) => {
    if (levels.length < rules.least)
      throw new BlockPropertyError("levels", "maturity-assessment: name at least two levels")
    const indexOf = (value: string, status: string) => {
      if (value.trim() === "") return null
      const index = Number(value) - 1
      if (!Number.isInteger(index) || index < 0 || index >= levels.length)
        throw new BlockPropertyError("areas", `maturity-assessment: ${status} must name a level by number`)
      return index
    }
    const columns: readonly Column[] = [
      { fr: "{layout.region.maturityAssessment.nameShare}" },
      ...levels.map(() => ({ fr: 1 })),
    ]
    const grid = gridOf(columns, "{space.100}", (kind) =>
      kind === "head" ? flat : { ...flat, t: "{space.100}", b: "{space.100}" },
    )
    const keys = keysOf(areas.map(({ name }) => name))
    const levelKeys = keysOf(levels)
    return scaleColumn("Maturity assessment", "{layout.region.maturity.w}", "{layout.region.maturity.h}", [
      kit.part("label", { name: "Finding", text: title, emphasis: "emphasised" }),
      {
        type: "frame",
        name: "Assessment",
        props: {
          sizing: { w: "fill", h: "hug" },
          layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
        },
        children: [
          ...ruledRows(kit, {
            grid,
            total: false,
            rowNames: keys.map((key) => `Row: ${key}`),
            header: [
              kit.part(
                "label",
                { name: "Model", text: model, size: "small", emphasis: "muted" },
                { cell: { row: 0, col: 0 } },
              ),
              ...levels.map((name, index) =>
                kit.part(
                  "label",
                  {
                    name: `Level: ${levelKeys[index]!}`,
                    text: `${String(index + 1)}\n${name}`,
                    size: "caption",
                    align: "center",
                  },
                  { cell: { row: 0, col: index + 1 } },
                ),
              ),
            ],
            body: areas.map(({ name, current, target }, index) => {
              if (name.trim() === "") throw new BlockPropertyError("areas", "maturity-assessment: name each capability")
              const key = keys[index]!
              const now = indexOf(current, "current")
              const aim = indexOf(target, "target")
              const missing = [now === null ? "Not assessed" : "", aim === null ? "Target unset" : ""]
                .filter(Boolean)
                .join(" · ")
              const tags =
                now === aim
                  ? [{ level: now, label: "Both" }]
                  : [
                      { level: now, label: "Current" },
                      { level: aim, label: "Target" },
                    ]
              return [
                {
                  type: "frame",
                  name: `Capability: ${key}`,
                  props: {
                    cell: { row: 0, col: 0 },
                    sizing: { w: "fill", h: "fill", minH: "{sizing.maturityCell}" },
                    layout: {
                      mode: "column",
                      gap: 0,
                      padding: flat,
                      align: "center-left",
                    },
                  },
                  children: [
                    kit.part("label", { name: `Name: ${key}`, text: name, size: "small" }),
                    ...(missing === ""
                      ? []
                      : [
                          kit.part("label", {
                            name: `Missing: ${key}`,
                            text: missing,
                            size: "caption",
                            emphasis: "muted",
                          }),
                        ]),
                  ],
                },
                ...tags.flatMap(({ level, label }) =>
                  level === null
                    ? []
                    : [
                        {
                          type: "frame" as const,
                          name: `Slot ${label}: ${key}`,
                          props: {
                            cell: { row: 0, col: level + 1 },
                            sizing: {
                              w: "fill" as const,
                              h: "fill" as const,
                              minH: "{sizing.maturityCell}" as const,
                            },
                            layout: { mode: "row" as const, gap: 0, padding: flat, align: "center-center" as const },
                          },
                          children: [
                            kit.part("point", {
                              treatment: "label",
                              name: `${label}: ${key}`,
                              text: label,
                              emphasis: label === "Current" ? "muted" : "emphasised",
                            }),
                          ],
                        },
                      ],
                ),
              ]
            }),
          }),
          kit.part("label", {
            name: "Assessment period",
            text: areas.some(({ current, target }) => current.trim() !== "" && Number(current) === Number(target))
              ? `${period} · Both = current and target`
              : period,
            size: "caption",
            emphasis: "muted",
          }),
        ],
      },
    ])
  },
  advice,
})
