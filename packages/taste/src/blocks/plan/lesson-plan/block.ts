import {
  advise,
  BlockPropertyError,
  filled,
  keysOf,
  list,
  reference,
  text,
  type Property,
  counts,
} from "../../../tree/index.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { gridOf, none, ruledRows } from "../../../families/tables/index.js"
import { columnFrame, originBox } from "../../../tree/index.js"

const rules = counts({ fewest: 2, most: 8, listed: 16 })
const advice =
  "Split a longer lesson at a natural transition. For meeting topics without activity times, use the agenda block."
const positiveMinutes = (value: number) => Number.isSafeInteger(value) && value > 0
const words = filled("")
const minutes = reference(null)

type Activity = { readonly activity: string; readonly minutes: number | null }
const activity: Property<Activity> = {
  type: "{ activity: a teaching or learning action, minutes: a positive whole number or null when untimed }",
  default: { activity: "", minutes: null },
  accepts(value): value is Activity {
    return (
      typeof value === "object" &&
      value !== null &&
      "activity" in value &&
      "minutes" in value &&
      Object.keys(value).length === 2 &&
      words.accepts(value.activity) &&
      minutes.accepts(value.minutes) &&
      (value.minutes === null || positiveMinutes(value.minutes))
    )
  },
}

export const lessonPlan = defineBlock({
  name: "lesson-plan",
  evidence: ["Learning outcomes and planned activities"],
  purpose: "Show how a lesson will unfold and how long each activity takes.",
  guidance:
    "Write activities in teaching order, from the introduction through practice to the close. Start each activity with a verb, and include a check that states what learners will do to show understanding. Give each activity its minutes, or null if the time is undecided.",
  layout: "grid",
  minimum: { w: "{sizing.lessonPlan.minimum.w}", h: "{sizing.lessonPlan.minimum.h}" },
  props: {
    title: text("More than half the workshop is paired practice", titleMeaning),
    subtitle: text("Feedback workshop, Toronto, 2026", subtitleMeaning),
    activities: list(
      activity,
      [
        { activity: "Introduce the feedback model", minutes: 5 },
        { activity: "Model a feedback conversation", minutes: 5 },
        { activity: "Practice a feedback conversation in pairs", minutes: 25 },
        { activity: "Submit an exit ticket with feedback for a new case", minutes: 5 },
        { activity: "Recap the model and name a next step", minutes: 5 },
      ],
      rules.listed,
      `two to eight activities in delivery order, each ${activity.type}. ${advice}`,
    ),
    sessionMinutes: reference(null, "the session budget in whole minutes, or null"),
  },
  variants: [],
  advice,
  build: ({ title, subtitle, activities, sessionMinutes }, kit) => {
    if (activities.length === 0)
      throw new BlockPropertyError("activities", `Give the lesson's teaching activities with minutes. ${advice}`)
    if (activities.length < rules.fewest)
      advise(
        "activities",
        "block-count",
        `One activity makes a thin lesson; a plan reads best with ${String(rules.fewest)} to ${String(rules.most)}. Split it into the introduction, the practice and the close.`,
      )
    if (activities.length > rules.most)
      advise(
        "activities",
        "block-count",
        `${String(activities.length)} activities are more than the ${String(rules.most)} a lesson plan reads well with. ${advice}`,
      )
    const total = activities.reduce((sum, { minutes }) => sum + (minutes ?? 0), 0)
    const complete = activities.every(({ minutes }) => minutes !== null)
    if (sessionMinutes !== null && (!positiveMinutes(sessionMinutes) || total > sessionMinutes))
      throw new BlockPropertyError(
        "sessionMinutes",
        "Give a whole-minute session budget that covers the activity minutes, or revise the timings.",
      )
    const columns = [
      { fr: 1 - kit.number("{layout.region.lessonPlan.timeShare}") },
      { fr: "{layout.region.lessonPlan.timeShare}" },
    ] as const
    const grid = gridOf(columns, "{space.200}", (kind) => ({
      ...none,
      t: kind === "head" ? 0 : "{space.150}",
      b: kind === "head" ? "{space.075}" : "{space.150}",
    }))
    const totalRow = complete
      ? [
          kit.part(
            "value-label",
            {
              name: "Lesson total",
              text:
                sessionMinutes === null || sessionMinutes === total
                  ? `${total} min total`
                  : `${total} min of ${sessionMinutes} min session`,
              weight: "bold",
              align: "right",
              table: "body",
            },
            { cell: { row: 0, col: 0, colSpan: 2 } },
          ),
        ]
      : []
    return columnFrame(
      "Lesson plan",
      { box: originBox("{sizing.lessonPlan.w}", "{sizing.lessonPlan.minimum.h}"), sizing: { w: "fixed", h: "hug" } },
      [
        ...(title === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
        ...(subtitle === "" ? [] : [kit.part("caption", { name: "Subtitle", text: subtitle })]),
        columnFrame(
          "Lesson activities",
          { sizing: { w: "fill", h: "hug" }, padding: { ...none, t: "{space.200}" } },
          ruledRows(kit, {
            header: [
              kit.part("cell", { name: "Activity header", text: "Learning activity", role: "head" }),
              kit.part("cell", { name: "Duration header", text: "Duration", role: "head", align: "end" }),
            ],
            body: [
              ...activities.map(({ activity, minutes }) => {
                const weight = complete && minutes !== null && minutes > total / 2 ? "bold" : "regular"
                return [
                  kit.part("label", { name: "Activity", text: activity, table: "body", weight }),
                  kit.part("value-label", {
                    name: "Duration",
                    text: minutes === null ? "Time TBD" : `${minutes} min`,
                    align: "right",
                    table: "body",
                    weight,
                  }),
                ]
              }),
              ...(complete ? [totalRow] : []),
            ],
            rowNames: [...keysOf(activities.map(({ activity }) => `Lesson: ${activity}`)), "Total"],
            total: complete,
            grid,
          }),
        ),
      ],
    )
  },
})
