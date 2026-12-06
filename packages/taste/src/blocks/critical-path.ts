import { BlockPropertyError, filled, type Item, items, reference, text, counts } from "../block-props.js"
import { fixedFacts } from "../fixed-facts.js"
import { defineBlock } from "./define-block.js"
import { columnFrame, noPadding, originBox, rowFrame } from "../block-tree.js"

const rules = counts({ most: 12, lanes: 3, standardRanks: 5, ranks: 6, idLength: 6 })
const advice =
  "Show the driving path to one finish and put the detailed schedule on another slide. Use a Gantt to compare planned dates."

type Task = Item<"id" | "name", "days" | "after">
type Activity = { readonly id: string; readonly name: string; readonly days: number; readonly after: readonly string[] }
type Scheduled = Activity & { readonly finish: number }
type Tail = { readonly days: number; readonly hops: number }

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `critical-path: ${note}`)
}

function schedule(given: readonly Task[]) {
  const tasks = new Map<string, Activity>()
  for (const task of given) {
    const id = task.id.trim()
    const name = task.name.trim()
    if (id === "" || id.length > rules.idLength || /[\s,]/u.test(id) || tasks.has(id))
      refuse("tasks", `Give every task a unique short identifier, such as A or B2. Check "${id}".`)
    if (name === "") refuse("tasks", `Give task ${id} a short action name.`)
    const duration = task.days?.trim() ?? ""
    const days = Number(duration)
    if (!/^\d+(?:\.\d+)?$/u.test(duration) || !Number.isFinite(days) || days <= 0)
      refuse(
        "tasks",
        `Give task ${id} a positive duration in days, or use a dependency map and mark the duration unknown.`,
      )
    if (task.after === undefined)
      refuse(
        "tasks",
        `Give task ${id} its predecessor IDs, or a blank after field if it starts the schedule. Use a dependency map if they are unknown.`,
      )
    const after = [
      ...new Set(
        task.after
          .split(",")
          .map((each) => each.trim())
          .filter(Boolean),
      ),
    ]
    tasks.set(id, { id, name, days, after })
  }
  const dated = new Map<string, Scheduled>()
  const visiting = new Set<string>()
  function visit(id: string): Scheduled {
    const known = dated.get(id)
    if (known !== undefined) return known
    if (visiting.has(id)) refuse("tasks", `The predecessors form a cycle at ${id}. Check which task comes first.`)
    const task = tasks.get(id)
    if (task === undefined)
      refuse("tasks", `Name the missing predecessor ${id}, or use a dependency map while checking the sequence.`)
    visiting.add(id)
    const after = task.after.map(visit)
    visiting.delete(id)
    const finish = Math.max(0, ...after.map((each) => each.finish)) + task.days
    const result = { ...task, finish }
    dated.set(id, result)
    return result
  }
  tasks.forEach(({ id }) => visit(id))
  const tail = new Map<string, Tail>()
  const terminal: Tail = { days: 0, hops: 0 }
  const scheduled = [...dated.values()]
  for (const task of scheduled.toReversed()) {
    const remaining = tail.get(task.id) ?? terminal
    for (const id of task.after) {
      const known = tail.get(id) ?? terminal
      tail.set(id, {
        days: Math.max(known.days, remaining.days + task.days),
        hops: Math.max(known.hops, remaining.hops + 1),
      })
    }
  }
  const ranks = 1 + Math.max(0, ...[...tail.values()].map(({ hops }) => hops))
  const ordered = scheduled.map((task) => ({ ...task, rank: ranks - 1 - (tail.get(task.id)?.hops ?? 0) }))
  const lanes = Math.max(...ordered.map(({ rank }) => ordered.filter((task) => task.rank === rank).length))
  if (ranks > rules.ranks || lanes > rules.lanes)
    refuse("tasks", `Keep the network to six ranks and three tasks per rank. ${advice}`)
  const total = Math.max(...ordered.map(({ finish }) => finish))
  if (!Number.isFinite(total)) refuse("tasks", `Use realistic working-day durations. ${advice}`)
  return { ordered, ranks, lanes, tail, total }
}

const shownDays = new Intl.NumberFormat("en", { maximumSignificantDigits: fixedFacts.criticalPathDaySignificantDigits })
const daysOf = (days: number) => `${shownDays.format(days)} ${days === 1 ? "day" : "days"}`

export const criticalPath = defineBlock({
  name: "critical-path",
  need: "plan",
  purpose: "Show which tasks determine when a scheduled milestone can be reached.",
  guidance:
    "State what determines the finish in the heading. Give each task an ID, a short action name, a duration in days, and a comma-separated list of predecessor IDs in after. Set after to an empty string for a task that can start immediately. Check each predecessor ID and resolve cycles. Use up to six dependency ranks and three tasks per rank. Six ranks need a wide slide. All durations use one calendar and the model assumes finish-to-start links with no lag. Name the finish milestone. Set near to a float threshold in days to mark near-critical links. Use a dependency map while durations or prerequisites are unknown.",
  layout: "graph",
  minimum: ({ tasks }) => {
    const { ranks } = schedule(tasks)
    const w =
      ranks === rules.ranks
        ? "{sizing.criticalPath.minimum.sixRanks}"
        : ranks === rules.standardRanks
          ? "{sizing.criticalPath.minimum.fiveRanks}"
          : "{sizing.criticalPath.minimum.w}"
    return { w, h: "{sizing.criticalPath.minimum.h}" }
  },
  advice,
  bodyWidthAdvice: { field: "tasks", note: `Six ranks need a wide slide. ${advice}` },
  props: {
    heading: filled("Switchgear sets the 24-day finish"),
    tasks: items(
      ["id", "name"],
      [
        { id: "A1", name: "Survey site", days: "4", after: "" },
        { id: "B1", name: "Order switchgear", days: "8", after: "A1" },
        { id: "C1", name: "Train operators", days: "7", after: "A1" },
        { id: "D1", name: "Fit switchgear", days: "7", after: "B1" },
        { id: "E1", name: "Run safety drills", days: "4", after: "C1" },
        { id: "F1", name: "Commission plant", days: "5", after: "D1, E1" },
      ],
      { min: 2, max: rules.most },
      ["days", "after"],
      advice,
    ),
    finish: text("Plant ready for service"),
    calendar: text("Mon–Fri", "the common working-day calendar"),
    near: reference(null, "a positive total float threshold in days, or null to show the critical path only"),
  },
  variants: [],
  build: ({ heading, tasks, finish, calendar, near }, kit) => {
    if (calendar.trim() === "")
      refuse("calendar", "Name the common working-day calendar, or use a dependency map until the calendar is known.")
    if (finish.trim() === "") refuse("finish", "Name the finish milestone this schedule drives.")
    if (near !== null && near <= 0) refuse("near", "Give a positive float threshold in days.")
    const { ordered, ranks, lanes, total, tail } = schedule(tasks)
    const tolerance = Number.EPSILON * total * rules.most
    const state = (duration: number) => {
      const slack = total - duration
      if (Math.abs(slack) <= tolerance) return "critical"
      return near !== null && slack - tolerance <= near ? "near" : "normal"
    }
    const end = (id: string) => tail.get(id)?.days ?? 0
    const status = ({ id, finish }: Scheduled) => state(finish + end(id))
    const nameOf = (task: Scheduled) => `Task: ${task.id}`
    const byId = new Map(ordered.map((task) => [task.id, task]))
    const terminalTasks = ordered.filter(({ id }) => !tail.has(id))
    const links = ordered
      .flatMap((task) =>
        task.after.map((id) => {
          const from = byId.get(id)!
          return { from, to: task, path: state(from.finish + task.days + end(task.id)) } as const
        }),
      )
      .toSorted((one, two) => Number(two.path === "critical") - Number(one.path === "critical"))
    const branches = ordered.filter((task) => links.filter(({ from }) => from === task).length > 1)
    const joins = ordered.filter(({ after }) => after.length > 1)
    const fork =
      lanes === 2 &&
      branches.length === 1 &&
      joins.length === 1 &&
      joins[0]?.after.length === 2 &&
      ordered.filter(({ after }) => after.length === 0).length === 1 &&
      terminalTasks.length === 1
    const branch = fork ? branches[0] : undefined
    const join = fork ? joins[0] : undefined
    const branchLead = links.find(({ from }) => from === branch)
    const joinLead = links.find(({ to }) => to === join)
    const finishNode = "Finish"
    const nodeSizing = { w: "fill", h: "hug", minH: "{sizing.criticalPath.node}" } as const
    const line = (
      from: string,
      to: string,
      path: ReturnType<typeof state>,
      ports: { departure?: "first-third" | "last-third"; landing?: "last-third" } = {},
    ) =>
      kit.part("arrow", {
        name: `${from} → ${to}`,
        from,
        to,
        emphasis: path === "critical" ? "emphasised" : path === "near" ? "muted" : "default",
        ...ports,
      })
    return columnFrame(
      "Critical path",
      {
        box: originBox("{layout.region.body.w}", "{sizing.criticalPath.h}"),
        sizing: { w: "fixed", h: "fixed" },
        gap: "{gap.related}",
      },
      [
        kit.part("header", { name: "Heading", text: heading, size: "regular" }),
        {
          type: "frame",
          name: "Task network",
          props: {
            sizing: { w: "fill", h: "fill" },
            layout: {
              mode: "graph",
              direction: "right",
              arrange: fork ? "tree" : "ranks",
              ranks: [...Array.from({ length: ranks }, () => ({ fr: 1 })), "hug"],
              gap: fork ? "{space.200}" : lanes < rules.lanes ? "{space.400}" : "{space.300}",
              rankGap: ranks < rules.standardRanks && lanes < rules.lanes ? "{space.400}" : "{space.150}",
              padding: noPadding,
            },
          },
          children: [
            ...ordered.map((task) => {
              const at = { graph: { rank: task.rank }, sizing: nodeSizing }
              const name = nameOf(task)
              const duration = daysOf(task.days)
              return status(task) === "critical"
                ? kit.part("highlight", { name, look: "critical-task", task: task.name, taskId: task.id, duration }, at)
                : kit.part(
                    "node",
                    {
                      name,
                      text: task.name,
                      context: task.id,
                      does: duration,
                      detail: "duration",
                      size: "detail",
                      outline: status(task) === "near" ? "dashed" : "solid",
                    },
                    at,
                  )
            }),
            rowFrame(
              "Finish rank",
              { graph: { rank: ranks }, sizing: { w: "hug", h: "hug" }, padding: { ...noPadding, l: "{space.125}" } },
              [
                kit.part(
                  "node",
                  {
                    name: finishNode,
                    text: finish.trim(),
                    context: "Finish",
                    does: daysOf(total),
                    detail: "duration",
                    size: "detail",
                  },
                  {
                    box: originBox("{sizing.criticalPath.finish}", 0),
                    sizing: { ...nodeSizing, w: "fixed" },
                  },
                ),
              ],
            ),
            ...links.map((link) =>
              line(nameOf(link.from), nameOf(link.to), link.path, {
                ...(link.from === branch ? { departure: link === branchLead ? "first-third" : "last-third" } : {}),
                ...(link.to === join && link !== joinLead ? { landing: "last-third" } : {}),
              }),
            ),
            ...terminalTasks.map((task) => line(nameOf(task), finishNode, state(task.finish))),
          ],
        },
        rowFrame("Schedule notes", { sizing: { w: "fill", h: "hug" }, gap: "{gap.group}", align: "center-left" }, [
          kit.part(
            "legend",
            {
              sampleSize: "diagram",
              entries: [
                { part: "swatch", props: { mark: "highlighted-node" }, words: "Critical path" },
                ...(near === null
                  ? []
                  : [
                      {
                        part: "swatch",
                        props: { mark: "group" },
                        words: `Near-critical · Up to ${daysOf(near)} of float`,
                      },
                    ]),
              ],
            },
            { sizing: { w: "fill", h: "hug" } },
          ),
          kit.part("label", {
            name: "Schedule basis",
            text: `From start · Working days (${calendar.trim()})`,
            size: "caption",
            fit: "hug",
          }),
        ]),
      ],
    )
  },
})
