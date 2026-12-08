import { BlockPropertyError, filled, focusIn, items, keysOf, text, counts } from "../../../block-props.js"
import { defineBlock } from "../../../families/kit/define-block.js"
import { columnFrame, noPadding, originBox } from "../../../block-tree.js"

const rules = counts({ fewest: 4, regularStages: 5, stages: 6 })
const advice =
  "Show one route at overview level and expand branches on separate slides. Use a flowchart for nested decisions."

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `pipeline: ${note}`)
}

export const pipeline = defineBlock({
  name: "pipeline",
  evidence: ["Roles and handoffs in a workflow or experience"],
  layout: "graph",
  purpose: "Trace data or work from a named source through each handoff to its destination.",
  guidance:
    "State the result of the route in the heading. List the main route from source to destination. Name one operation per stage. For a second route, give its stages in split and name the shared stages it starts from and rejoins at. Name each route's workload. To emphasize one operation, set focus to its name and give it a short note. For a direct source-to-destination handoff, name the transfer.",
  minimum: ({ stages, split, from, to }) => {
    const names = stages.map(({ name }) => name.trim())
    const bypassed = split.length === 0 ? 0 : names.indexOf(to.trim()) - names.indexOf(from.trim()) - 1
    const count = Math.max(stages.length, stages.length - bypassed + split.length)
    return {
      w: count > rules.regularStages ? "{sizing.pipeline.minimum.wide.w}" : "{sizing.pipeline.minimum.w}",
      h: "{sizing.pipeline.minimum.h}",
    }
  },
  advice,
  bodyWidthAdvice: {
    field: "stages",
    note: "Split the route across slides, or use a wide slide for six stages.",
  },
  props: {
    heading: filled("One ledger records routine and flagged claims"),
    stages: items(
      ["name"],
      [
        { name: "Claims portal" },
        { name: "Sort claims" },
        { name: "Check receipts", note: "Match receipts to policy" },
        { name: "Post decisions" },
        { name: "Claims ledger" },
      ],
      { min: 2, max: rules.stages },
      ["note"],
      advice,
    ),
    split: items(["name"], [{ name: "Review exceptions" }], { min: 0, max: rules.stages }, ["note"], advice),
    from: text("Sort claims"),
    to: text("Post decisions"),
    workload: text("Routine claims"),
    parallelWorkload: text("Flagged claims"),
    focus: text("Check receipts"),
    transfer: text("", 'name the transfer for two stages, or "" for a longer route'),
  },
  variants: [],
  build: ({ heading, stages, split, from, to, workload, parallelWorkload, focus, transfer }, kit) => {
    const main = stages.map(({ name }) => name.trim())
    const alternate = split.map(({ name }) => name.trim())
    const middle = main.slice(1, -1)
    const names = [...main, ...alternate]
    const start = main.indexOf(from.trim())
    const join = main.indexOf(to.trim())
    const branch = alternate.length > 0
    if (branch && (start < 0 || join <= start + 1))
      refuse("split", "Choose a shared stage before the split and a later stage where both routes rejoin.")
    if (
      branch &&
      (workload.trim() === "" || parallelWorkload.trim() === "" || workload.trim() === parallelWorkload.trim())
    )
      refuse("parallelWorkload", "Name the distinct workload on each route.")
    if (middle.some((name) => name === "") || alternate.some((name) => name === ""))
      refuse("stages", "Name one operation per stage.")
    if (names.some((name, at) => name !== "" && names.indexOf(name) !== at))
      refuse("stages", "Give each stage its own name so you can refer to it.")
    if (main[0] === "" && main.at(-1) === "") refuse("stages", "Name the source or destination to anchor the route.")
    if (main.length === 2 && transfer.trim() === "")
      refuse("transfer", "Name the transfer, or use process flow to explain a transformation.")
    if (main.length !== 2 && transfer.trim() !== "")
      refuse("transfer", 'A transfer is drawn only on a two-stage route. Give "" and name each handoff as a stage.')
    const otherCount = branch ? start + 1 + alternate.length + main.length - join : main.length
    const count = Math.max(main.length, otherCount)
    if (count > rules.stages) refuse("stages", advice)
    if (main.length !== 2 && Math.min(main.length, otherCount) < rules.fewest)
      refuse(
        "stages",
        "Give each route four to six stages, counting endpoints, or use process flow for a shorter operation.",
      )
    const lit = focusIn("pipeline", focus.trim(), names)
    if (
      lit !== "" &&
      !(stages.find(({ name }) => name.trim() === lit) ?? split.find(({ name }) => name.trim() === lit))?.note?.trim()
    )
      refuse("focus", "Add a brief note that says what happens at the emphasized stage.")
    const keys = keysOf(names, (at) => (at === 0 ? "Unknown source" : "Unknown destination")).map(
      (key) => `Stage: ${key}`,
    )
    const rankOf = (at: number) => {
      if (!branch) return at
      if (at >= main.length) return start + 1 + at - main.length
      return at < join ? at : at + Math.max(0, count - main.length)
    }
    const line = (from: string, to: string, label = "") =>
      kit.part("flow-arrow", { name: `${from} → ${to}`, from, to, label })
    const mainKeys = keys.slice(0, main.length)
    const otherKeys = branch ? [keys[start]!, ...keys.slice(main.length), keys[join]!] : []
    return columnFrame(
      "Pipeline",
      {
        box: originBox("{layout.region.body.w}", "{sizing.pipeline.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{space.300}",
      },
      [
        kit.part("header", { name: "Heading", text: heading, size: "regular" }),
        {
          type: "frame",
          name: "Pipeline routes",
          props: {
            sizing: { w: "fill", h: "fill" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: "ranks",
              ranks: Array.from({ length: count }, () => ({ fr: 1 })),
              rankGap: main.length === 2 ? "{space.800}" : branch ? "{space.400}" : "{space.300}",
              gap: "{space.900}",
              padding: noPadding,
            },
          },
          children: [
            ...[...stages, ...split].map(({ note }, at) => {
              const name = names[at]!
              const source = at === 0
              const destination = at === main.length - 1
              const context = source
                ? "Source"
                : destination
                  ? "Destination"
                  : branch && at === start + 1
                    ? workload.trim()
                    : branch && at === main.length
                      ? parallelWorkload.trim()
                      : ""
              return kit.part(
                "node",
                {
                  name: keys[at]!,
                  text: name || "Not yet known",
                  textPart: "label",
                  context,
                  does: note?.trim() ?? "",
                  size: "detail",
                  align: "center",
                  tone: name === lit && lit !== "" ? "light" : "quiet",
                  emphasis: name === lit && lit !== "" ? "emphasised" : "default",
                },
                { graph: { rank: rankOf(at) }, sizing: { w: "fill", h: "hug", minH: "{sizing.pipeline.node}" } },
              )
            }),
            ...mainKeys.slice(1).map((to, at) => line(mainKeys[at]!, to, main.length === 2 ? transfer : "")),
            ...otherKeys.slice(1).map((to, at) => line(otherKeys[at]!, to)),
          ],
        },
      ],
    )
  },
})
