import {
  pastMost,
  advise,
  BlockPropertyError,
  choice,
  focusIn,
  items,
  keysOf,
  text,
  counts,
  quote,
} from "../../../tree/index.js"
import { drawBlock, type Child, columnFrame, originBox, rowFrame } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const rules = counts({ fewest: 3, most: 6, roomySteps: 4 })

export const processFlow = defineBlock({
  name: "process-flow",
  evidence: ["Steps in order or repeated in a loop"],
  purpose: "Connect process steps.",
  guidance:
    "Name each step with a verb and its object. Focus sets one step in the accent to draw the eye, with no claim about progress. Set current to the step a project is in now only when the slide reports progress: the steps before it read Done and the ones after it Upcoming. Choose chevron for a continuous row of steps.",
  layout: "sequence",
  minimum: { w: "{sizing.processFlow.minimum.w}" },
  props: {
    steps: items(
      ["name", "how"],
      [
        { name: "Take the order", how: "Stores, web and app feed one queue" },
        { name: "Pick and pack", how: "Warehouse team, within two hours" },
        { name: "Hand to carrier", how: "Two carriers, one daily pickup" },
        { name: "Deliver", how: "Next day for 94% of parcels" },
      ],
      { min: rules.fewest, max: rules.most, deferMax: true, least: 2 },
    ),
    focus: text("Pick and pack"),
    current: text(
      "",
      'the step the work is in now, which prints Done, Current and Upcoming, or "" to show no progress',
    ),
    variant: choice(["arrows", "chevron"], "arrows"),
  },
  variants: ["chevron"],
  build: ({ steps, focus, current: now, variant }, kit) => {
    const names = steps.map(({ name }) => name)
    const twice = names.find((name, at) => names.indexOf(name) !== at)
    if (twice !== undefined)
      throw new BlockPropertyError(
        "steps",
        `process-flow: two steps are named ${quote(twice)}; give each step its own name`,
      )
    if (steps.length < rules.fewest)
      advise(
        "steps",
        "block-count",
        `two steps are fewer than the ${String(rules.fewest)} or more a process reads well with. Add the steps between, or show a before and after.`,
      )
    pastMost("steps", steps.length, rules.most, {
      things: "steps",
      reads: "a process",
      fix: "Group neighbouring steps under one name, or split the process across two slides.",
    })
    const current = names.indexOf(focusIn("process-flow", now, names, "current"))
    const focused = focus === "" ? current : names.indexOf(focusIn("process-flow", focus, names))
    const progress = current >= 0
    const roomy = steps.length <= rules.roomySteps
    const chevrons = variant === "chevron"
    const showStatus = !chevrons && progress
    const gap = chevrons ? "{space.050}" : roomy ? "{space.800}" : "{space.900}"
    const along = { sizing: { w: "fill", h: "hug" }, gap } as const
    const keys = keysOf(names)
    return columnFrame(
      "Process flow",
      {
        box: originBox("{layout.region.body.w}", 0),
        sizing: { w: "fixed", h: "hug" },
        gap: showStatus ? "{space.200}" : "{gap.group}",
      },
      [
        ...(showStatus
          ? [
              rowFrame(
                "Step status",
                along,
                keys.map((key, at) =>
                  kit.part("caption", {
                    name: `${key} status`,
                    text: at < current ? "Done" : at === current ? "Current" : "Upcoming",
                    size: "compact",
                    weight: "bold",
                    emphasis: at === current ? "emphasised" : "default",
                  }),
                ),
              ),
            ]
          : []),
        rowFrame("Steps", along, [
          ...steps.map(({ name }, at) => {
            const step = {
              name: keys[at]!,
              text: name,
              tone: at === focused || (progress && at <= current) ? "light" : "quiet",
              emphasis: at === focused ? "emphasised" : "default",
            }
            if (chevrons) {
              const first = at === 0
              const chevron = kit.part("chevron", { ...step, tail: first ? "flat" : "notched" })
              return drawBlock({
                ...chevron,
                props: { ...chevron.props, geometry: { kind: "preset", name: first ? "homePlate" : "chevron" } },
              })
            }
            const tone = progress && at < current && at !== focused ? "soft" : step.tone
            return kit.part(
              "node",
              { ...step, tone, textPart: "label", size: roomy ? "regular" : "small" },
              {
                sizing: { w: "fill", h: "fill", minH: roomy && !showStatus ? "{sizing.step}" : "{sizing.step.small}" },
              },
            )
          }),
          ...(chevrons
            ? []
            : keys
                .slice(1)
                .map((key, at) =>
                  kit.part("flow-arrow", { name: `${keys[at]!} to ${key}`, from: keys[at]!, to: key }),
                )),
        ]),
        rowFrame(
          "Hows",
          along,
          steps.map(({ how }, at): Child => {
            const caption = kit.part("caption", { name: `${keys[at]!} how`, text: how })
            return chevrons
              ? columnFrame(
                  `${keys[at]!} detail`,
                  { sizing: { w: "fill", h: "hug" }, padding: { t: 0, r: "{space.200}", b: 0, l: 0 } },
                  [caption],
                )
              : caption
          }),
        ),
      ],
    )
  },
})
