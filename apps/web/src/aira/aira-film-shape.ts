import type { ModelMessage, ResultBlock, ToolAnswer, ToolCall } from "@airdesign/catalog"
import { shapeSizes, type FilmShape } from "@airdesign/doom"
import { toolAnswer } from "@/aira/aira-answers"
import { executeTool, type Ran } from "@/aira/aira-early"
import { holdsNoShot, type FilmFields } from "@/aira/aira-film-note"
import type { AiraChat } from "@/aira/aira-chat"
import { withAppNote, withFilm } from "@/aira/aira-context"
import { stoppedAnswer } from "@/aira/aira-stop"
import type { Called } from "@/aira/aira-tool-call"
import { shapeAsked } from "@/aira/film-shape-words"

type Size = { readonly w: number; readonly h: number }
type Turn = {
  readonly deck: string
  readonly asked: readonly string[]
  readonly run: (call: ToolCall) => Promise<Ran>
  readonly landed: (call: ToolCall, ran: Ran) => void
}

const writes = /\b(?:insert|variables|format|paste)\s*\(/u
const slips: ReadonlySet<string> = new Set(["script", "field", "dead", "kind", "base", "batch"])
const waits =
  "This call waits. The call before it was refused, and this one comes after it: it needs its shape, its layers and its place. Send only that call again, repaired. This one then runs by itself, and its answer comes with that one. Don't send it again."

const ranLater = "This call waited for the repaired one and ran later."

const scriptOf = ({ input }: ToolCall) => (typeof input.script === "string" ? input.script : "")
const blocksOf = ({ content }: Pick<ToolAnswer, "content">): readonly ResultBlock[] =>
  typeof content === "string" ? [{ type: "text", text: content }] : content
const textBlock = (text: string): ResultBlock => ({ type: "text", text })

const shotsIn = (script: string) => script.match(/\bkind\s*:\s*["'`]shot["'`]/gu)?.length ?? 0
const inserts = (script: string) => /\binsert\s*\(/u.test(script)
const namedBy = ({ input, id }: ToolCall) => (typeof input.summary === "string" ? `"${input.summary}"` : id)
const listed = (calls: readonly ToolCall[]) => calls.map(namedBy).join(", ")
const ranNow = (call: ToolCall) => `The call that waited, ${namedBy(call)}, ran now. Its answer:`
const notRun = (calls: readonly ToolCall[], why: string) =>
  `The calls that waited did not run, because ${why}: ${listed(calls)}. Send what is still missing.`

function neverRan(messages: readonly ModelMessage[], answers: readonly ToolAnswer[]): string | undefined {
  const calls = new Map<string, ToolCall>()
  const waiting = new Map<string, ToolCall>()
  const read = (block: ToolAnswer | ResultBlock) => {
    if (block.type === "tool_result") {
      const call = calls.get(block.tool_use_id)
      if (block.content === waits && call !== undefined) waiting.set(call.id, call)
      else blocksOf(block).forEach(read)
    }
    if (block.type !== "text" || !/^(?:Note from the app: )?The calls? that waited/u.test(block.text)) return
    for (const call of waiting.values()) if (block.text.includes(namedBy(call))) waiting.delete(call.id)
  }
  for (const { role, content } of messages) {
    if (typeof content === "string") continue
    if (role === "assistant") for (const block of content) block.type === "tool_use" && calls.set(block.id, block)
    else for (const block of content) if (block.type === "text" || block.type === "tool_result") read(block)
  }
  answers.forEach(read)
  return waiting.size === 0 ? undefined : notRun([...waiting.values()], "the answer before this one ended early")
}

function withoutWaits(message: ModelMessage, done: ReadonlySet<string>): ModelMessage {
  if (message.role !== "user" || typeof message.content === "string") return message
  if (!message.content.some((block) => block.type === "tool_result" && done.has(block.tool_use_id))) return message
  const content = message.content.map((block) =>
    block.type === "tool_result" && done.has(block.tool_use_id) ? { ...block, content: ranLater } : block,
  )
  return { ...message, content }
}

type Ended = { readonly call: ToolCall; readonly called: Called }

function withAnswers(called: Called, ran: readonly Ended[], more: readonly ResultBlock[]): Called {
  const last = ran.findLast((each) => each.called.landed !== undefined)?.called.landed
  const cut = ran.find((each) => each.called.cut !== undefined)?.called.cut
  return {
    ...called,
    answer: { ...called.answer, content: [...blocksOf(called.answer), ...more] },
    ...(last === undefined ? {} : { landed: last }),
    ...(cut === undefined ? {} : { cut }),
  }
}

export type FilmShapeTurn = ReturnType<typeof filmShapeTurn>

export type ByHand = { readonly say: () => string | undefined; readonly heard: () => void }

export const withHands = (sent: ModelMessage, byHand: ByHand | undefined): ModelMessage => {
  const told = byHand?.say()
  return told === undefined ? sent : withAppNote(sent, told)
}

export function filmShapeTurn(film: FilmFields | undefined, { deck, asked, run, landed }: Turn) {
  const isNew = film !== undefined && holdsNoShot(film)
  const now = film?.size as Size | undefined
  const isPicked = now !== undefined && now.w <= now.h
  const shape: FilmShape | undefined = isNew
    ? asked.toReversed().flatMap((words) => shapeAsked(words, isPicked) ?? [])[0]
    : undefined
  const wanted = shape === undefined ? undefined : shapeSizes[shape]
  let due = wanted !== undefined && (wanted.w !== now?.w || wanted.h !== now.h)
  let isStuck = false
  let broken = ""
  let held: ToolCall[] = []
  let fresh: ToolCall[] = []
  const replaced: string[] = []
  const isWriting = (call: ToolCall) =>
    isNew &&
    call.name === executeTool &&
    (call.input.deck === undefined || call.input.deck === deck) &&
    writes.test(scriptOf(call))
  async function runHeld() {
    const ran: Ended[] = []
    for (let call = held.shift(); call !== undefined; call = held.shift()) {
      const done = await run(call)
      landed(call, done)
      ran.push({ call, called: done.called })
      if (done.called.landed === undefined) replaced.push(call.id)
      if (!slips.has(done.called.refusal ?? "")) continue
      broken = scriptOf(call)
      break
    }
    const told = ran.flatMap(({ call, called }) => [textBlock(ranNow(call)), ...blocksOf(called.answer)])
    const left = held.length === 0 ? [] : [textBlock(`Still waiting for the refused one, repaired: ${listed(held)}.`)]
    return { ran, told: [...told, ...left] }
  }
  return {
    opening(
      sent: ModelMessage,
      { history, answers }: Pick<AiraChat, "history" | "answers">,
      byHand?: ByHand,
    ): ModelMessage {
      const notes = [neverRan(history, answers), byHand?.say()].flatMap((note) => note ?? [])
      const told = notes.length === 0 ? sent : withAppNote(sent, notes.join("\n"))
      return film === undefined ? told : withFilm(told, JSON.stringify(due ? { ...film, size: wanted } : film))
    },
    async run(call: ToolCall): Promise<Ran> {
      if (!isWriting(call)) return run(call)
      if (isStuck) {
        fresh.push(call)
        const called: Called = { answer: toolAnswer(call.id, waits, false), ok: false, run: undefined, waits: true }
        return { called, once: "", sent: call }
      }
      if (due && wanted !== undefined) {
        due = false
        const input = { deck, script: `variables(${JSON.stringify({ size: wanted })})` }
        const size = { ...call, id: `${call.id}-shape`, input }
        const set = await run(size)
        landed(size, set)
        if (set.called.cut !== undefined || set.called.stopped === true)
          return { ...set, sent: call, called: { ...set.called, answer: stoppedAnswer(call) } }
      }
      const ran = await run(call)
      isStuck = slips.has(ran.called.refusal ?? "")
      if (isStuck && held.length === 0) broken = scriptOf(call)
      return ran
    },
    nextReply() {
      held = [...held, ...fresh]
      fresh = []
      isStuck = false
    },
    async answered(calls: readonly ToolCall[], { id }: ToolCall, called: Called): Promise<Called> {
      const sent = calls.filter(isWriting)
      if (held.length === 0 || sent.at(-1)?.id !== id) return called
      const script = scriptOf(sent[0]!)
      const again = sent.length > 1 || (called.landed !== undefined && shotsIn(script) > shotsIn(broken))
      if (again) {
        const text = notRun(held, "you sent more than the repaired one")
        replaced.push(...held.splice(0).map((each) => each.id))
        return withAnswers(called, [], [textBlock(text)])
      }
      if (called.landed === undefined) return called
      if (inserts(broken) && !inserts(script))
        return withAnswers(called, [], [textBlock(`Still waiting for the refused one, repaired: ${listed(held)}.`)])
      const { ran, told } = await runHeld()
      return withAnswers(called, ran, told)
    },
    async rest(history: readonly ModelMessage[]) {
      if (held.length === 0) return undefined
      const { ran, told } = await runHeld()
      const text = told.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("\n")
      const done = new Set(ran.map(({ call }) => call.id))
      const at = ran.find(({ called }) => called.cut !== undefined)
      return {
        sent: withAppNote({ role: "user", content: [] }, text),
        history: history.map((message) => withoutWaits(message, done)),
        ...(at?.called.cut === undefined ? {} : { cut: { once: at.called.cut, call: at.call } }),
      }
    },
    replaced: (): readonly string[] => replaced,
  }
}
