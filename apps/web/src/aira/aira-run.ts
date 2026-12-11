import {
  catalog,
  projectTools,
  readAiraPlan,
  screenshotNotFitted,
  type ResultBlock,
  type Run,
  type RunRow,
  type ToolAnswer,
  type ToolCall,
} from "@airdesign/catalog"
import { cappedScreenshots, toolAnswer } from "@/aira/aira-answers"
import { sendTool, type ToolOutcome } from "@/aira/aira-wire"
import { fieldsOf } from "@/lib/fields-of"
import { airaCopy } from "@/copy/aira-copy"

type Said = Parameters<typeof sendTool>[7]

export type SlideMarks = ReadonlyMap<string, string>
export type CheckedMarks = WeakMap<RunRow, string | undefined>

export type PlanEvent =
  | { readonly type: "plan-checking"; readonly run: Run; readonly key: string }
  | { readonly type: "plan-result"; readonly answer: ToolAnswer; readonly run?: Run }

const executeTool = projectTools(catalog).find((tool) => tool.op === "execute")?.name ?? ""
const rowLimit = 40

export function checkedCount(run: Run | undefined): number {
  return run?.rows.filter((row) => row.state === "done").length ?? 0
}

export function runEndGate(run: Run, stalled: boolean) {
  const keys = run.rows.filter(unfinished).map(({ key }) => key)
  if (keys.length === 0) return { kind: "complete" } as const
  if (!stalled) {
    const text =
      keys.length === 1
        ? `Row ${keys[0]} is not checked. Check it, or leave it with a reason.`
        : `Rows ${keys.join(", ")} are not checked. Check them, or leave them with a reason.`
    return { kind: "continue", text } as const
  }
  const rows = run.rows.map((row): RunRow =>
    unfinished(row) ? { ...row, state: "left", reason: "not finished" } : row,
  )
  return { kind: "left", run: { ...run, rows } } as const
}

function unplannedBrief(asked: string): Run["brief"] {
  const answer = asked.trim()
  const fitted = answer.length > 500 ? `${answer.slice(0, 499)}…` : answer
  return { audience: "Not stated", answer: fitted === "" ? "Not stated" : fitted, style: "Not stated" }
}

export async function changedSlidesRun({
  asked,
  slides,
  deck,
  send,
  rpc,
  signal,
  said,
}: {
  readonly asked: string
  readonly slides: readonly string[]
  readonly deck: string
  readonly send: typeof fetch
  readonly rpc: number
  readonly signal: AbortSignal
  readonly said?: Said
}): Promise<Run | undefined> {
  if (slides.length < 2) return undefined
  const rows: RunRow[] = []
  for (const [at, slide] of slides.slice(0, rowLimit).entries()) {
    const script = runCheckScript(slide, false)
    const outcome = await sendTool(send, rpc + at, executeTool, { deck, script }, signal, undefined, [], said).catch(
      () => undefined,
    )
    if (signal.aborted) return undefined
    const { validSlide, problems, measured, title } = slideReading(outcome, slide)
    if (!validSlide) continue
    rows.push({
      key: slide,
      job: "Changed slide",
      title: (title ?? airaCopy.untitledSlide).slice(0, 240),
      slide,
      state: "checking",
      attempts: 0,
      ...(measured ? { problems } : {}),
      looked: false,
    })
  }
  return rows.length < 2 ? undefined : { brief: unplannedBrief(asked), rows }
}

export function reopenRows(run: Run, keys: ReadonlySet<string>): Run {
  return {
    ...run,
    rows: run.rows.map((row) => (keys.has(row.key) ? { ...row, state: "checking", looked: false } : row)),
  }
}

export function unmarkedDoneRows(run: Run | undefined, checked: CheckedMarks): readonly RunRow[] {
  return run?.rows.filter((row) => row.state === "done" && !checked.has(row)) ?? []
}

export function markCheckedRows(rows: readonly RunRow[], checked: CheckedMarks, marks: SlideMarks): void {
  for (const row of rows) checked.set(row, marks.get(row.slide ?? ""))
}

export function editedDoneRows(run: Run, checked: CheckedMarks, marks: SlideMarks): ReadonlySet<string> {
  const edited = run.rows.filter(
    (row) => row.state === "done" && checked.has(row) && checked.get(row) !== marks.get(row.slide ?? ""),
  )
  return new Set(edited.map(({ key }) => key))
}

export function unfinished(row: RunRow): boolean {
  return row.state === "planned" || row.state === "checking"
}

function reviseRun(
  run: Run | undefined,
  proposed: Pick<Run, "brief"> & {
    readonly rows: readonly Omit<RunRow, "state" | "attempts" | "looked" | "problems" | "slide" | "reason">[]
  },
): Run | undefined {
  if (run?.rows.some((row, index) => row.state === "done" && proposed.rows[index]?.key !== row.key)) return undefined
  const previous = new Map(run?.rows.map((row) => [row.key, row]))
  return {
    brief: proposed.brief,
    rows: proposed.rows.map((row) => {
      const kept = previous.get(row.key)
      if (kept === undefined) return { ...row, state: "planned", attempts: 0, looked: false }
      const { slide, state, attempts, problems, looked, reason } = kept
      return { ...row, slide, state, attempts, problems, looked, reason }
    }),
  }
}

function replaceRunRow(run: Run, row: RunRow): Run {
  return { ...run, rows: run.rows.map((each) => (each.key === row.key ? row : each)) }
}

function runCheckScript(slide: string, look = true): string {
  const target = JSON.stringify(slide)
  return [
    `const { id, kind, measured, problems, children, nodes } = get({ target: ${target} });`,
    ...(look ? [`if (kind === "slide") { screenshot({ target: ${target} }) }`] : []),
    'const title = (nodes.find((node) => node.role === "title") ?? nodes.find((node) => node.text !== undefined))?.text;',
    "({ id, kind, measured, problems, blank: children.length === 0, title })",
  ].join("\n")
}

function slideReading(outcome: ToolOutcome | undefined, slide: string) {
  const result = fieldsOf(outcome?.fields?.result)
  const validSlide = outcome?.ok === true && result?.kind === "slide" && result.id === slide
  const reported = validSlide ? measuredProblems(result.problems) : undefined
  const problems =
    reported !== undefined && result?.blank === true ? [...reported, "This slide is blank. Add its content."] : reported
  const measured = problems !== undefined && result?.measured !== false
  const title = typeof result?.title === "string" ? result.title.split("\n")[0]?.trim() : undefined
  return { validSlide, problems, measured, title: title === "" ? undefined : title }
}

function measuredProblems(raw: unknown): readonly string[] | undefined {
  if (!Array.isArray(raw)) return undefined
  const notes = raw.map((item) => fieldsOf(item)?.note)
  return notes.every((note) => typeof note === "string") ? notes : undefined
}

function checkImage(outcome: ToolOutcome | undefined, slide: string) {
  const fields = outcome?.fields
  if (!Array.isArray(fields?.screenshots) || fields.screenshots[0] !== slide) return undefined
  if (fields.screenshotRev !== undefined && fields.screenshotRev !== fields.rev) return undefined
  return outcome?.screenshots?.find((block) => block.type === "image")
}

function checkedRunRow({
  id,
  row,
  slide,
  outcome,
  answers,
}: {
  readonly id: string
  readonly row: RunRow
  readonly slide: string
  readonly outcome: ToolOutcome | undefined
  readonly answers: readonly ToolAnswer[]
}): { readonly row: RunRow; readonly answer: ToolAnswer } {
  const { validSlide, problems, measured } = slideReading(outcome, slide)
  const noPainter = outcome?.fields?.screenshotStatus === "no-painter"
  const image = validSlide ? checkImage(outcome, slide) : undefined
  const fits = image !== undefined && fitsImage(id, image, answers)
  const done = measured && problems?.length === 0 && (fits || noPainter)
  const note = !validSlide
    ? "The slide could not be read. Use the slide's node ID and try again."
    : !measured
      ? "The slide layout could not be measured. Check again after the fonts load."
      : fits
        ? undefined
        : image !== undefined
          ? screenshotNotFitted
          : noPainter
            ? "There is no painter open for this deck."
            : "The slide screenshot did not arrive for this revision. Check again."
  const state = done ? "done" : "checking"
  const attempts = row.attempts + Number(!done)
  const next = !done && attempts >= 3 ? "Fix the row before checking again, or leave it with a reason." : undefined
  const text = JSON.stringify({ key: row.key, slide, state, attempts, problems, looked: fits, note, next })
  return {
    row: { ...row, slide: validSlide ? slide : row.slide, state, attempts, problems, looked: fits },
    answer: toolAnswer(id, text, validSlide, fits ? [{ type: "text", text }, image] : undefined),
  }
}

function fitsImage(id: string, image: ResultBlock, answers: readonly ToolAnswer[]): boolean {
  const content = cappedScreenshots([...answers, toolAnswer(id, "", true, [image])]).at(-1)?.content
  return Array.isArray(content) && content.some((block) => block.type === "image")
}

export async function callPlan({
  call,
  deck,
  previous,
  answers,
  send,
  rpc,
  signal,
  update,
  said,
}: {
  readonly call: ToolCall
  readonly deck: string
  readonly previous: Run | undefined
  readonly answers: readonly ToolAnswer[]
  readonly send: typeof fetch
  readonly rpc: number
  readonly signal: AbortSignal
  readonly update: (event: PlanEvent) => void
  readonly said?: Said
}): Promise<void> {
  const input = readAiraPlan(call.input)
  const refuse = (message: string) => update({ type: "plan-result", answer: toolAnswer(call.id, message, false) })
  const slideGone = async (slide: string) => {
    const read = { deck, script: runCheckScript(slide, false) }
    const outcome = await sendTool(send, rpc, executeTool, read, signal, undefined, [], said).catch(() => undefined)
    return outcome?.ok === false && outcome.fields?.refusal === "dead"
  }
  if (input === undefined)
    return refuse(
      "Send one form: {brief, rows}, {check, slide}, or {leave, reason}. Use 1 to 40 rows with unique keys.",
    )
  if ("brief" in input) {
    const run = reviseRun(previous, input)
    if (run === undefined) return refuse("Keep every done row at its current position.")
    update({ type: "plan-result", run, answer: toolAnswer(call.id, "Plan saved.", true) })
    return
  }
  const key = "leave" in input ? input.leave : input.check
  const row = previous?.rows.find((each) => each.key === key)
  if (previous === undefined || row === undefined) return refuse("Use a row key from the current plan.")
  if (row.state === "left") return refuse("This row was already left.")
  if ("leave" in input) {
    if (row.state === "done") return refuse("Leave an unfinished row.")
    const run = replaceRunRow(previous, { ...row, state: "left", reason: input.reason })
    update({
      type: "plan-result",
      run,
      answer: toolAnswer(call.id, JSON.stringify({ key, state: "left", reason: input.reason }), true),
    })
    return
  }
  if (previous.rows.some((each) => each.key !== row.key && each.slide === input.slide))
    return refuse("Use a different slide. This slide already belongs to another row.")
  if (row.slide !== undefined && row.slide !== input.slide && !(await slideGone(row.slide)))
    return refuse("Check this row against its original slide ID. It is still on the deck.")
  update({ type: "plan-checking", key, run: replaceRunRow(previous, { ...row, state: "checking", looked: false }) })
  const outcome = await sendTool(
    send,
    rpc + 1,
    executeTool,
    { deck, script: runCheckScript(input.slide) },
    signal,
    undefined,
    [],
    said,
  ).catch(() => undefined)
  if (signal.aborted) return refuse("The check stopped. Check the slide again before relying on it.")
  const checked = checkedRunRow({ id: call.id, row, slide: input.slide, outcome, answers })
  update({ type: "plan-result", run: replaceRunRow(previous, checked.row), answer: checked.answer })
}
