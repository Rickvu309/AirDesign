import { advise, BlockPropertyError, filled, gridMost, items, keysOf, list, counts } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { flat, scaleColumn } from "../../../families/plots/index.js"
import { type Column, gridOf, ruledRows } from "../../../families/tables/index.js"
import { columnFrame } from "../../../tree/index.js"

const rules = counts({ least: 2, levels: 5 })
const advice = "Split by capability domain, or use maturity ladder to explain the model."
const levels = list(
  filled("Level"),
  ["Ad hoc", "Repeatable", "Standardized", "Monitored", "Adaptive"],
  gridMost.columns - 1,
  `named levels in ascending order, two to five reading best. ${advice}`,
)

export const maturityAssessment = defineBlock({
  name: "maturity-assessment",
  evidence: ["Alternatives with comparable criteria"],
  purpose: "Compare current and target maturity by capability on one named ladder.",
  guidance:
    "Give two to seven capability rows. Current and target are one-based level numbers in text. An empty string records a missing status. Name the assessment model and snapshot period.",
  layout: "grid",
  minimum: { w: "{sizing.maturityAssessment.minimum.w}", h: "{sizing.maturityAssessment.minimum.h}" },
  props: {
    title: filled("Release checks have the farthest to go"),
    model: filled("Platform operations maturity model"),
    period: filled("Q3 2026 assessment and Q1 2027 targets"),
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
      { min: 1, max: gridMost.rows, best: "2 to 7" },
      [],
      advice,
    ),
  },
  variants: [],
  build: ({ title, model, period, levels, areas }, kit) => {
    if (levels.length === 0)
      throw new BlockPropertyError("levels", "maturity-assessment: name the levels of the ladder")
    if (levels.length < rules.least || levels.length > rules.levels)
      advise(
        "levels",
        "block-count",
        levels.length < rules.least
          ? "1 level leaves no ladder to climb; it reads best with two to five. Name the level above or below it."
          : `${String(levels.length)} levels are more than the ${String(rules.levels)} a maturity ladder reads well with. Merge neighbouring levels.`,
      )
    if (areas.length < rules.least)
      advise(
        "areas",
        "block-count",
        "1 capability makes a thin assessment; it reads best with two to seven. Add the capabilities it is weighed against.",
      )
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
    const grid = gridOf(columns, "{space.100}", (kind) => ({
      ...flat,
      t: kind === "head" ? 0 : "{space.125}",
      b: kind === "head" ? "{space.150}" : "{space.125}",
    }))
    const keys = keysOf(areas.map(({ name }) => name))
    const levelKeys = keysOf(levels)
    return scaleColumn("Maturity assessment", "{layout.region.maturity.w}", "{layout.region.maturity.h}", [
      kit.part("label", { name: "Finding", text: title, size: "heading-compact" }),
      columnFrame("Assessment", { sizing: { w: "fill", h: "hug" }, padding: flat }, [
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
              .join(", ")
            const tags =
              now === aim
                ? [{ level: now, label: "Both" }]
                : [
                    { level: now, label: "Current" },
                    { level: aim, label: "Target" },
                  ]
            return [
              columnFrame(
                `Capability: ${key}`,
                {
                  cell: { row: 0, col: 0 },
                  sizing: { w: "fill", h: "fill", minH: "{sizing.maturityCell}" },
                  padding: flat,
                  align: "center-left",
                },
                [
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
              ),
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
            ? `${period}. Both = current and target`
            : period,
          size: "caption",
          emphasis: "muted",
        }),
      ]),
    ])
  },
  advice,
})
