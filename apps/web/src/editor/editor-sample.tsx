import { catalog, projectTools, type AgentOp, type Run, type RunRow, type RunRowState } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { memoryDoomRemote, memoryStorage } from "@airdesign/live"
import { useState } from "react"
import type { AiraChat, AiraExchange, AiraStep } from "@/aira/aira-loop"
import type { AiraTarget } from "@/aira/aira-target"
import type { AiraStart } from "@/aira/aira-panel"
import { sampleDeck } from "@/samples/sample-slides"
import { Editor } from "./editor"
import type { EditorStart } from "./editor-start"
import type { Saving } from "@/editing/save-shown"

const deck = "sample-deck"
const asked = "Make a strategy review for the board from my notes. Lead with the numbers, then the three levers."
const resets = "2026-11-30T08:00:00.000Z"
const usage = { used: 38, allowed: 100, resets }
const spent = { used: 100, allowed: 100, resets }
const usageReader =
  (week: typeof usage): NonNullable<AiraStart["usage"]> =>
  () =>
    Promise.resolve({ kind: "usage", email: "sample@airdesign.app", usage: week, available: true })
const loadUsage = usageReader(usage)

const toolOf = (op: AgentOp) => projectTools(catalog).find((tool) => tool.op === op)?.name ?? op

type ToolStep = Extract<AiraStep, { kind: "tool" }>

const step = (
  op: AgentOp,
  at: number,
  state: "working" | "done",
  summary?: string,
  words: Pick<ToolStep, "lone" | "cleared"> = {},
): ToolStep => ({
  kind: "tool",
  id: `sample-${String(at)}`,
  name: toolOf(op),
  state,
  ...(summary === undefined ? {} : { summary }),
  ...words,
})

const said: AiraStep = { kind: "text", text: "Seven slides from your notes, numbers first, then the three levers." }

function chatOf(exchange: Omit<AiraExchange, "asked">, week = usage): AiraChat {
  return { deck, history: [], answers: [], usage: week, exchanges: [{ asked, ...exchange }] }
}

const planSlides = [
  ["strategy", "Scale profitable growth across three markets"],
  ["results", "Growth came from existing accounts"],
  ["segments", "Enterprise led net new revenue"],
  ["product", "Adoption is growing across the portfolio"],
  ["priorities", "Focus investment on three levers"],
  ["execution", "Give each lever an owner"],
  ["roadmap", "Sequence the investment over three quarters"],
] as const

function sampleRun(working: boolean): Run {
  return {
    brief: { audience: "Board", answer: "Scale profitable growth across three markets", style: "Annual review" },
    rows: planSlides.map(([job, title], index) => {
      const slide = sampleDeck.slides[index]
      const state: RunRowState = !working || index === 0 ? "done" : index === 1 ? "checking" : "planned"
      return {
        key: `s${String(index + 1)}`,
        job,
        title,
        state,
        ...(state === "planned" || slide === undefined ? {} : { slide }),
        attempts: 0,
        looked: state === "done",
      }
    }),
  }
}

const longTitle =
  "Even in the regions where acquisition costs rose fastest, existing customers renewed at a higher rate and kept recurring revenue ahead of plan"
const supportTitles = [
  "Discounts drove most of the change in gross margin",
  "Renewals are strongest in markets with dedicated account teams",
  "A shorter onboarding period reduces the cost to serve",
  "Two distribution partners account for most new demand",
  "Customers adopt more products after their first renewal",
  "The pipeline can sustain the current pace through June",
  "The current team can cover the first phase of expansion",
  "Focus the next hiring round on customer success",
  "Support effort normalizes after the first month",
  "Track retention and cost to serve in every market",
  "A staged rollout limits the cost of a wrong forecast",
  "Monthly reviews give the team time to adjust investment",
  "The board can approve the first phase this quarter",
]

const outlineRun: Run = {
  brief: sampleRun(true).brief,
  rows: [
    ...sampleRun(true).rows.map((row, index): RunRow => ({
      key: row.key,
      job: row.job,
      title: index === 1 ? longTitle : row.title,
      state: "planned",
      looked: false,
      attempts: 0,
    })),
    ...supportTitles.map((title, index): RunRow => ({
      key: `support-${String(index + 1)}`,
      job: "evidence",
      title,
      state: "planned",
      looked: false,
      attempts: 0,
    })),
  ],
}

const progressRun: Run = {
  ...outlineRun,
  rows: outlineRun.rows.map((row, index): RunRow => {
    const slide = index < 4 ? sampleDeck.slides[index] : undefined
    if (slide === undefined) return row
    const state = index === 3 ? "checking" : "done"
    return { ...row, slide, state, looked: state === "done" }
  }),
}

const summaryRun: Run = {
  brief: sampleRun(false).brief,
  rows: sampleRun(false)
    .rows.slice(0, 4)
    .map((row, index) =>
      index === 3
        ? { ...row, state: "left", looked: false, reason: "The notes did not include adoption by product." }
        : row,
    ),
}

const done = chatOf({
  steps: [
    said,
    step("execute", 2, "done"),
    { kind: "text", text: "Your deck is ready. Every number comes from your notes." },
  ],
  end: "done",
  run: sampleRun(false),
  runs: ["sample-run"],
})

const reviewDraft = "Build a deck for the board from these sources."
const files = [
  {
    details: { name: "Q3 board review.pdf", bytes: 4_875, kind: "document" },
    source: {
      type: "document",
      title: "Q3 board review.pdf",
      source: { type: "text", media_type: "text/plain", data: "Revenue reached $4.2M." },
    },
  },
  {
    details: { name: "Revenue.csv", bytes: 21, kind: "document" },
    source: {
      type: "document",
      title: "Revenue.csv",
      source: { type: "text", media_type: "text/plain", data: "Quarter,Revenue\nQ3,$4.2M" },
    },
  },
] satisfies NonNullable<AiraStart["files"]>
const target: AiraTarget = { label: "Slide 1", slides: sampleDeck.slides.slice(0, 1), layers: [] }
const selected = "Add a results grid to this slide"
const queued = "Keep it concise."
const question = {
  question: "Who will see the deck?",
  options: ["The board", "The product team"],
}
const targeted = (steps: readonly AiraStep[], end: "working" | "done" = "working"): AiraChat => ({
  ...done,
  exchanges: [{ asked: selected, target, steps, end, runs: end === "done" ? ["sample-run"] : [] }],
})

const builtSteps = [
  "Read a design guide",
  "Set the annual review style",
  "Build the strategy slide",
  "Build the results slide",
  "Fix a lone word on the results slide",
  "Build the segments slide",
]
const closing =
  "The deck leads with the numbers, then the three levers. I left the product slide out because your notes did not include adoption by product."

export const airaSamples = {
  thinking: {
    chat: chatOf({ steps: [], end: "working", runs: [] }),
    activity: { phase: "waiting" },
  },
  streaming: {
    chat: chatOf({
      steps: [
        {
          kind: "text",
          text: "Seven slides from your notes, numbers first. I’ll build each one, look at it, and fix what I find before",
        },
      ],
      end: "working",
      runs: [],
    }),
    activity: { phase: "writing" },
  },
  steps: {
    chat: chatOf({
      steps: [
        said,
        ...builtSteps.map((summary, at) => step("execute", at + 2, "done", summary)),
        step("execute", 9, "working", "Build the product slide"),
      ],
      end: "working",
      run: progressRun,
      runs: ["sample-run"],
    }),
    activity: { phase: "tool", tool: "sample-9" },
  },
  wordHop: {
    chat: chatOf({
      steps: [
        said,
        ...builtSteps.slice(0, 3).map((summary, at) => step("execute", at + 2, "done", summary)),
        step("execute", 5, "done", "Build the segments slide", { lone: ["n:43"] }),
        step("execute", 6, "done", "Tighten the segments title", { cleared: ["n:43"] }),
        step("execute", 7, "working", "Build the pipeline slide"),
      ],
      end: "working",
      run: progressRun,
      runs: ["sample-run"],
    }),
    activity: { phase: "tool", tool: "sample-7" },
  },
  reconnecting: {
    chat: chatOf({ steps: [said], end: "working", run: progressRun, runs: ["sample-run"] }),
    activity: { phase: "reconnecting" },
  },
  outline: { chat: chatOf({ steps: [], end: "working", run: outlineRun, runs: [] }) },
  progress: { chat: chatOf({ steps: [], end: "working", run: progressRun, runs: ["sample-run"] }) },
  summary: {
    chat: chatOf({
      steps: [said, step("execute", 2, "done", "Build the strategy slide"), { kind: "text", text: closing }],
      end: "done",
      run: summaryRun,
      runs: ["sample-run"],
    }),
  },
  working: {
    chat: chatOf({
      steps: [said, step("execute", 2, "working")],
      end: "working",
      run: sampleRun(true),
      runs: ["sample-run"],
    }),
  },
  done: { chat: done },
  selection: { draft: selected, target },
  queue: {
    chat: targeted([{ kind: "text", text: "I will add a results grid to the slide." }, step("execute", 2, "working")]),
    queued: [{ id: 1, text: queued, target }],
    target,
  },
  question: {
    chat: targeted([
      { kind: "text", text: "I will add a results grid to the slide." },
      step("execute", 2, "done"),
      { kind: "added", text: queued, target },
      { kind: "question", id: "sample-question", question },
    ]),
  },
  answered: {
    target,
    chat: targeted(
      [
        { kind: "text", text: "I will add a results grid to the slide." },
        step("execute", 2, "done"),
        { kind: "added", text: queued, target },
        { kind: "question", id: "sample-question", question, answer: "The board" },
        { kind: "text", text: "Lead with the claim. Then show the evidence." },
      ],
      "done",
    ),
  },
  resumable: {
    chat: chatOf({
      steps: [said, step("execute", 2, "done")],
      end: "stopped",
      pageClosed: true,
      run: sampleRun(true),
      runs: ["sample-run"],
    }),
    usage: loadUsage,
  },
  failed: { chat: chatOf({ steps: [said, step("execute", 2, "done")], end: "failed", runs: ["sample-run"] }) },
  overloaded: { chat: chatOf({ steps: [], end: "overloaded", runs: [] }) },
  connectionLost: { chat: chatOf({ steps: [said], end: "connection-lost", runs: [] }) },
  turnOpen: { chat: chatOf({ steps: [], end: "turn-open", runs: [] }) },
  cutOff: { chat: chatOf({ steps: [], end: "cut-off", runs: [] }) },
  limit: {
    chat: chatOf({ steps: [said], end: "out-of-usage", runs: [] }, spent),
    usage: usageReader(spent),
  },
  long: {
    chat: done,
    draft:
      "Make the revenue chart tell the story faster. Lead with the 2025 number, then show the trend across all five years. Keep our colors and label each bar with its value. Add one takeaway line under the title, and cut the source note down to a single line so the slide breathes.",
  },
  draftFiles: { files, draft: reviewDraft },
  sentFiles: {
    chat: {
      ...done,
      exchanges: [
        {
          asked: reviewDraft,
          files: files.map(({ details }) => details),
          steps: [{ kind: "text", text: "Revenue reached $4.2M in Q3. I’ll lead with that number." }],
          end: "done",
          runs: [],
        },
      ],
    },
  },
} satisfies Record<string, AiraStart>

export const sampleText = sampleDeck.ids["subtitle"]

export const saveSamples = {
  offline: { status: { kind: "offline" }, online: false },
  unreached: { status: { kind: "offline" }, online: true },
  setAside: { status: { kind: "set-aside", edits: 2, tooLarge: false }, online: true },
  setAsideTooLarge: { status: { kind: "set-aside", edits: 1, tooLarge: true }, online: true },
} satisfies Record<string, Saving>

const groupSizes = [1, 3, 3]

function grouped(): doom.Edit {
  const first = sampleDeck.slides[0]
  const row = first === undefined ? undefined : doom.parentOf(sampleDeck.doom.nodes.get(first))
  const deckId = sampleDeck.ids["deck"]
  if (row == null || deckId === undefined) return sampleDeck.edit
  let rowAt = row.at
  let start = 0
  const writes = groupSizes.slice(1).flatMap((size, group): doom.Write[] => {
    start += groupSizes[group] ?? 0
    rowAt = doom.orderKeyBetween(rowAt, null)
    const id = doom.nodeId(`group:${String(group + 1)}`)
    let at: doom.OrderKey | null = null
    return [
      { node: id, prop: "type", value: "slideRow" },
      { node: id, prop: "parent", value: { id: deckId, at: rowAt } },
      ...sampleDeck.slides.slice(start, start + size).map((slide): doom.Write => {
        at = doom.orderKeyBetween(at, null)
        return { node: slide, prop: "parent", value: { id, at } }
      }),
    ]
  })
  return { ...sampleDeck.edit, writes: [...sampleDeck.edit.writes, ...writes] }
}

export const groupedSample = { groups: groupSizes, size: doom.deckOf(sampleDeck.doom).size }

const sampleRunAuthor = { kind: "agent", id: "aira", name: "Aira", run: "sample-run" } as const

function opened(edit: doom.Edit, runEdited: boolean) {
  const remote = memoryDoomRemote(edit)
  const ready = remote.create({ deck }).then(async () => {
    if (!runEdited) return
    const writes = sampleDeck.slides.slice(0, 3).map((slide): doom.Write => ({
      node: slide,
      prop: "name",
      value: doom.propOf(sampleDeck.doom.nodes.get(slide), "name") ?? "Strategy review",
    }))
    await remote.edit({ deck, edit: { once: "sample-run", phase: "start", author: sampleRunAuthor, writes } })
    await remote.edit({
      deck,
      edit: { once: "sample-run-stop", phase: "stop", author: sampleRunAuthor, writes: [] },
    })
  })
  return {
    remote: {
      ...remote,
      async open(input: Parameters<typeof remote.open>[0]) {
        await ready
        return remote.open(input)
      },
    },
    storage: memoryStorage(),
  }
}

const blank = doom.doomFromTree({ theme: doom.deckOf(sampleDeck.doom).theme, slides: [{ children: [] }] }).edit

export function EditorSample({
  start,
  runEdited = false,
  empty = false,
  edit,
}: {
  readonly start: EditorStart
  readonly runEdited?: boolean
  readonly empty?: boolean
  readonly edit?: doom.Edit
}) {
  const [open] = useState(() =>
    opened(edit ?? (empty ? blank : start.grid === undefined ? sampleDeck.edit : grouped()), runEdited),
  )
  return (
    <div className="relative">
      <Editor id={deck} open={open} start={{ ...start, aira: { usage: loadUsage, ...start.aira } }} />
    </div>
  )
}
