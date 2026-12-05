import { filled, items, text, counts } from "../block-props.js"
import type { Child, LayoutFrame } from "../block-tree.js"
import { defineBlock } from "./define-block.js"
import { flat, gridTrack, networkRules } from "./network.js"

const limits = counts({ arms: 3, standard: 2, exclusions: 3, reasons: 2 })
const advice = "Reconcile the counts, split by phase, or use a data table of counts by group and phase."
const { refuse, named } = networkRules("participant-flow", advice)
const sum = (values: readonly number[]) => values.reduce((total, value) => total + value, 0)
const counted = (label: string, n: number) => `${label} (n = ${String(n)})`

function count(value: string, field: string, label: string) {
  const n = Number(value)
  if (!/^\d+$/u.test(value) || !Number.isSafeInteger(n)) refuse(field, `supply a whole count for ${label}`)
  return n
}

function reasonsOf(given: string, n: number, label: string) {
  const lines = given.trim() ? given.trim().split("\n") : []
  if (lines.length > limits.reasons) refuse("arms", `give up to two counted reasons for ${label}`)
  const values = lines.map((line) => {
    const [, amount, reason] = /^(\d+) (\S.*)$/u.exec(line) ?? []
    if (!amount || !reason || /^protocol deviations?\b/iu.test(reason))
      return refuse("arms", `give a specific reason for ${label}, preceded by its count`)
    return { n: count(amount, "arms", label), reason }
  })
  if (sum(values.map(({ n }) => n)) !== n)
    refuse("arms", `give reasons that account for all ${String(n)} participants ${label}`)
  return values
}

function withReasons(label: string, n: number, given: string, context: string): readonly string[] {
  const reasons = reasonsOf(given, n, context)
  const [only] = reasons
  if (reasons.length === 1 && only !== undefined) return [`${counted(label, n)} · ${only.reason}`]
  return [counted(label, n), ...reasons.map(({ n, reason }) => counted(reason, n))]
}

export const participantFlow = defineBlock({
  name: "participant-flow",
  need: "explain",
  purpose: "Account for the participants in a randomised trial from screening to primary analysis.",
  guidance:
    'Supply assessed as a count or "not recorded". Give the pre-randomisation exclusion reasons and counts. Give each arm its counts for allocation, receipt, intervention completion, follow-up, loss, and analysis. Use discontinued for the number who stopped treatment early, or "not applicable" where the design rules it out. Reason fields take one count followed by a specific reason per line, such as "2 Withdrew". Use the caption for full group names if the boxes use shorter names.',
  advice,
  bodyWidthAdvice: { field: "arms", note: "Use two arms on a 4:3 slide. " + advice },
  layout: "graph",
  minimum: ({ arms }) => ({
    w: arms.length > limits.standard ? "{sizing.participantFlow.minimum.wide.w}" : "{sizing.participantFlow.minimum.w}",
    h: "{sizing.participantFlow.minimum.h}",
  }),
  variants: [],
  props: {
    heading: filled("104 of 108 randomised participants were analysed"),
    caption: text("Illustrative trial · Text reminders vs usual care · Participant counts through week 12"),
    assessed: text("128", 'a whole count or "not recorded"'),
    exclusions: items(
      ["reason", "count"],
      [
        { reason: "Ineligible", count: "12" },
        { reason: "Declined", count: "6" },
        { reason: "Schedule conflict", count: "2" },
      ],
      { min: 0, max: limits.exclusions },
      [],
      advice,
    ),
    arms: items(
      [
        "name",
        "allocated",
        "received",
        "completed",
        "notReceived",
        "discontinued",
        "followed",
        "lost",
        "lossReasons",
        "analysed",
        "analysisReasons",
      ],
      [
        {
          name: "Text reminders",
          allocated: "54",
          received: "52",
          completed: "51",
          notReceived: "2 Withdrew",
          discontinued: "1",
          followed: "51",
          lost: "3",
          lossReasons: "3 Unreachable",
          analysed: "51",
          analysisReasons: "3 No visit record",
        },
        {
          name: "Usual care",
          allocated: "54",
          received: "54",
          completed: "54",
          notReceived: "",
          discontinued: "0",
          followed: "53",
          lost: "1",
          lossReasons: "1 Moved away",
          analysed: "53",
          analysisReasons: "1 No visit record",
        },
      ],
      { min: 2, max: limits.arms },
      [],
      advice,
    ),
  },
  build: ({ heading, caption, assessed, exclusions, arms }, kit) => {
    const excluded = [
      ...named(
        "exclusions",
        exclusions.map(({ reason, count: given }) => ({
          name: reason,
          n: count(given, "exclusions", reason),
        })),
      ).values(),
    ]
    const totalExcluded = sum(excluded.map(({ n }) => n))
    const groups = [...named("arms", arms).values()]
    const totalRandomised = sum(groups.map(({ allocated, name }) => count(allocated, "arms", `${name} allocation`)))
    const totalAssessed = assessed === "not recorded" ? undefined : count(assessed, "assessed", "eligibility")
    if (totalAssessed !== undefined && totalAssessed !== totalExcluded + totalRandomised)
      refuse("assessed", `assessed must equal excluded plus randomised (${String(totalExcluded + totalRandomised)})`)
    const card = (
      name: string,
      lines: readonly string[],
      row: number,
      col: number,
      tone: "quiet" | "light" = "quiet",
      height: "fill" | "hug" = "fill",
    ) =>
      kit.part(
        "node",
        { name, text: lines.join("\n"), weight: "regular", tone, size: "detail", inset: "compact" },
        { cell: { row, col }, sizing: { w: "fill", h: height } },
      )
    const link = (from: string, to: string, direction: "right" | "down", routes = "elbow") =>
      kit.part("flow-arrow", { name: `${from} to ${to}`, from, to, direction, route: routes, ends: "touch" })
    const rows = counts({ eligibility: 0, split: 1, allocation: 2, followUp: 3, analysis: 4 })
    const finalCol = (arms.length - 1) * 2 + 1
    const entrySpan = arms.length > limits.standard ? 2 : 1
    const splitAt = (name: string, col: number, colSpan = 1): LayoutFrame => ({
      type: "frame",
      name: `Split position: ${name}`,
      props: {
        cell: { row: rows.split, col, colSpan },
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: 0, padding: flat, align: "center-center" },
      },
      children: [gridTrack(name, { row: 0, col: 0 }, { w: 0, h: 0 })],
    })
    const phases: readonly { readonly title: string; readonly row: number; readonly label?: string }[] = [
      { title: "Enrolment", row: rows.eligibility },
      { title: "Allocation", row: rows.allocation },
      { title: "Follow-up", row: rows.followUp },
      { title: "Primary analysis", row: rows.analysis, label: "**Primary**\n**analysis**" },
    ]
    const phaseLabels = phases.map(({ title, row, label }): LayoutFrame => ({
      type: "frame",
      name: `Phase slot: ${title}`,
      props: {
        cell: { row, col: 0 },
        sizing: { w: "fill", h: "fill" },
        layout: { mode: "column", gap: 0, padding: { ...flat, t: "{space.100}" }, align: "top-left" },
      },
      children: [kit.part("label", { name: `Phase: ${title}`, text: label ?? `**${title}**`, size: "caption" })],
    }))
    const paths = groups.flatMap((arm, at): Child[] => {
      const { key, name } = arm
      const n = (value: string, label: string) => count(value, "arms", `${name}: ${label}`)
      const allocated = n(arm.allocated, "allocated")
      const received = n(arm.received, "received")
      const completed = n(arm.completed, "completed intervention")
      const followed = n(arm.followed, "completed follow-up")
      const lost = n(arm.lost, "lost to follow-up")
      const analysed = n(arm.analysed, "analysed")
      const stopped = arm.discontinued === "not applicable" ? undefined : n(arm.discontinued, "discontinued")
      if (received > allocated || completed > received || (stopped ?? 0) !== received - completed)
        refuse("arms", `reconcile allocation, receipt, completion and discontinuation for "${name}"`)
      if (followed + lost !== allocated || analysed > allocated)
        refuse("arms", `reconcile follow-up and analysis with allocation for "${name}"`)
      const col = at * 2 + 1
      const allocation = `Allocation: ${key}`
      const followUp = `Follow-up: ${key}`
      const analysis = `Analysis: ${key}`
      return [
        card(
          allocation,
          [
            `**${name}** · ${counted("Allocated", allocated)}`,
            counted("Received", received),
            ...withReasons("Did not receive", allocated - received, arm.notReceived, `who did not receive ${name}`),
            counted("Completed treatment", completed),
          ],
          rows.allocation,
          col,
          "light",
        ),
        card(
          followUp,
          [
            counted("Completed follow-up", followed),
            ...withReasons("Lost to follow-up", lost, arm.lossReasons, `lost to follow-up in ${name}`),
            ...(stopped === undefined ? [] : [counted("Stopped treatment", stopped)]),
          ],
          rows.followUp,
          col,
        ),
        card(
          analysis,
          [
            `**${counted("Analysed", analysed)}**`,
            ...withReasons("Excluded", allocated - analysed, arm.analysisReasons, `excluded from analysis in ${name}`),
          ],
          rows.analysis,
          col,
        ),
        splitAt(`Split: ${key}`, col),
        link(`Split: ${key}`, allocation, "down"),
        link(allocation, followUp, "down"),
        link(followUp, analysis, "down"),
      ]
    })
    return {
      type: "frame",
      name: "Participant flow",
      props: {
        box: {
          x: 0,
          y: 0,
          w: arms.length > limits.standard ? "{layout.region.body.w}" : "{layout.region.participantFlow.w}",
          h: "{layout.region.participantFlow.h}",
          rotation: 0,
          flipH: false,
          flipV: false,
        },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: 0, padding: flat, align: "top-left" },
      },
      children: [
        kit.part("header", { name: "Heading", text: heading, size: "small" }),
        ...(caption.trim() ? [kit.part("label", { name: "Caption", text: caption, size: "caption" })] : []),
        {
          type: "frame",
          name: "Trial flow",
          props: {
            sizing: { w: "fill", h: "hug" },
            layout: {
              mode: "grid",
              gap: arms.length > limits.standard ? "{space.050}" : "{space.100}",
              padding: arms.length > limits.standard ? flat : { ...flat, t: "{space.200}" },
              columns: ["hug", ...arms.flatMap((_, at) => (at === 0 ? [{ fr: 1 }] : ["hug" as const, { fr: 1 }]))],
              rows: ["hug", "hug", "hug", "hug", "hug"],
            },
          },
          children: [
            gridTrack("Phase gutter", { row: 0, col: 0 }, { w: "{sizing.participantFlow.phase}", h: 0 }),
            ...arms
              .slice(1)
              .map((_, at) =>
                gridTrack(
                  `Arm channel ${String(at + 1)}`,
                  { row: 0, col: (at + 1) * 2 },
                  { w: "{sizing.participantFlow.channel}", h: 0 },
                ),
              ),
            ...phaseLabels,
            {
              type: "frame",
              name: "Entry",
              props: {
                cell: { row: rows.eligibility, col: 1, colSpan: entrySpan },
                sizing: { w: "fill", h: "fill" },
                layout: {
                  mode: "column",
                  gap: arms.length > limits.standard ? "{space.150}" : "{space.200}",
                  padding: flat,
                  align: "top-left",
                },
              },
              children: [
                card(
                  "Eligibility",
                  [
                    totalAssessed === undefined
                      ? "Assessed for eligibility (not recorded)"
                      : counted("Assessed for eligibility", totalAssessed),
                  ],
                  0,
                  0,
                  "quiet",
                  "hug",
                ),
                card("Randomisation", [`**${counted("Randomised", totalRandomised)}**`], 0, 0, "light", "hug"),
                link("Eligibility", "Randomisation", "down"),
              ],
            },
            kit.part(
              "panel",
              {
                name: "Screening exclusions",
                title: counted("Excluded", totalExcluded),
                density: "flow",
              },
              {
                cell: { row: rows.eligibility, col: finalCol },
                sizing: { w: "fill", h: "fill" },
                children: excluded.map(({ key, name, n }) =>
                  kit.part("value-label", { name: `Screening reason: ${key}`, text: counted(name, n), side: "none" }),
                ),
              },
            ),
            link("Eligibility", "Screening exclusions", "right"),
            splitAt("Allocation split", 1, entrySpan),
            kit.part("branch", {
              name: "Randomisation stem",
              from: "Randomisation",
              to: "Allocation split",
              direction: "down",
            }),
            ...paths,
            kit.part("branch", {
              name: "Allocation branches",
              from: `Split: ${groups[0]!.key}`,
              to: `Split: ${groups.at(-1)!.key}`,
              direction: "right",
            }),
          ],
        },
      ],
    }
  },
})
