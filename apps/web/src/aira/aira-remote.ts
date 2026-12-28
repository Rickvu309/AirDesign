import {
  useEffect,
  useImperativeHandle,
  type Dispatch,
  type ReactNode,
  type RefObject,
  type SetStateAction,
} from "react"
import type { WelcomeStarter, WelcomeSuggestions } from "@/aira/aira-welcome"
import type { AiraOpening } from "@/aira/aira-opening"
import type { TakenBack } from "@/aira/aira-undo"
import type { AiraPointing } from "@/aira/use-target-until-dismissed"
import type { AiraChat, AiraEnd, AiraExchange, OtherFile } from "@/aira/aira-chat"
import type { AttachmentDetails } from "@/aira/aira-attachments"
import { siteAsked } from "@/aira/aira-person"
import { chatTitle, pastGreeting } from "@/aira/aira-chat-title"

export type AiraRemote = {
  readonly ask: (text: string) => boolean
  readonly write: (text: string) => void
  readonly focus: () => void
  readonly stop: () => void
  readonly attach: (files: readonly File[]) => void
  readonly wait: () => void
  readonly ready: () => Promise<Answered>
  readonly takeBack: (runs: readonly string[]) => Promise<TakenBack | "working">
}

export type Answered = Pick<AiraNow, "end" | "answers" | "busy">

export type AiraPhotos = {
  readonly take: (files: readonly File[], lost?: () => void) => void
  readonly record: (file: File) => Promise<string | undefined>
  readonly coming: boolean
  readonly tray?: (onRemoved: (files: readonly File[]) => void) => ReactNode
}

export type AiraNow = {
  readonly count: number
  readonly said?: number
  readonly asked?: string | undefined
  readonly site?: string | undefined
  readonly files?: readonly Pick<AttachmentDetails, "name" | "bytes">[]
  readonly title?: string | undefined
  readonly end?: AiraEnd | undefined
  readonly answers?: readonly (readonly string[])[]
  readonly answering: boolean
  readonly making?: boolean
  readonly closed?: boolean
  readonly settled: boolean
  readonly busy?: boolean
  readonly others: readonly OtherFile[]
  readonly unfinished: readonly OtherFile[]
}

type Asked = Pick<AiraChat, "exchanges" | "requestAt"> & Partial<Pick<AiraChat, "history">>

const whole: ReadonlySet<AiraEnd> = new Set(["working", "done", "undone"])

function unfinishedIn(exchanges: readonly AiraExchange[]): readonly OtherFile[] {
  const left = new Map<string, OtherFile>()
  for (const { others = [], end } of exchanges) {
    for (const { deck } of others) left.delete(deck)
    const last = others.at(-1)
    if (last !== undefined && last.closed !== true && !whole.has(end)) left.set(last.deck, last)
  }
  return [...left.values()]
}

export function airaNow(chat: Asked, answering: boolean, settled: boolean): AiraNow {
  const { exchanges } = chat
  const last = exchanges.at(-1)
  const about = pastGreeting(last?.asked ?? "")
    .replace("https://", "")
    .replace("http://", "")
  return {
    count: exchanges.length,
    said: exchanges.reduce((sum, { steps }) => sum + 1 + steps.filter(({ kind }) => kind === "added").length, 0),
    asked: last?.asked,
    site: siteAsked(exchanges),
    files: exchanges.flatMap(({ files = [] }) => files.map(({ name, bytes }) => ({ name, bytes }))),
    title: about === "" ? undefined : chatTitle(about),
    end: last?.end,
    answers: exchanges.flatMap(({ runs }) => (runs.length === 0 ? [] : [runs])),
    answering,
    making: makingShots(chat),
    settled,
    others: last?.others ?? [],
    unfinished: unfinishedIn(exchanges),
  }
}

const shotIn = /kind:\s*["']shot["']/u

export function makingShots({ history = [], exchanges, requestAt = 0 }: Asked): boolean {
  const last = exchanges.at(-1)
  if (last?.end !== "working") return false
  const landed = new Set(last.steps.flatMap((step) => (step.kind === "tool" && step.state === "done" ? [step.id] : [])))
  return !history.slice(requestAt).some(({ role, content }) => {
    if (role !== "assistant" || typeof content === "string") return false
    const shots = content.filter(
      (block) => block.type === "tool_use" && typeof block.input.script === "string" && shotIn.test(block.input.script),
    )
    return shots.length > 0 && shots.every((block) => block.type === "tool_use" && landed.has(block.id))
  })
}

export type AiraReach = {
  readonly remote?: RefObject<AiraRemote | null>
  readonly onNow?: (now: AiraNow) => void
  readonly starter?: WelcomeStarter | undefined
  readonly suggestions?: WelcomeSuggestions | undefined
  readonly photos?: AiraPhotos
  readonly opening?: AiraOpening | undefined
  readonly pointing?: AiraPointing | undefined
}

export function useAiraNow(now: AiraNow, onNow: AiraReach["onNow"]) {
  const shown = JSON.stringify(now)
  useEffect(() => {
    onNow?.(JSON.parse(shown) as AiraNow)
  }, [shown, onNow])
}

export function useAiraRemote(
  remote: AiraReach["remote"],
  {
    ask,
    attach,
    release,
    setDraft,
    field,
    stop,
    ready,
    takeBack,
  }: {
    readonly ask: (text: string) => boolean
    readonly attach: (files: readonly File[]) => void
    readonly release: () => void
    readonly setDraft: Dispatch<SetStateAction<string>>
    readonly field: RefObject<HTMLTextAreaElement | null>
    readonly stop: () => void
    readonly ready: AiraRemote["ready"]
    readonly takeBack: AiraRemote["takeBack"]
  },
) {
  const add = (text: string) =>
    setDraft((held) => (held.trim() === "" ? text : held.endsWith(text) ? held : `${held}\n\n${text}`))
  const focus = () => {
    requestAnimationFrame(() => field.current?.focus())
  }
  useImperativeHandle(remote, () => ({
    ask: (text) => ask(text),
    attach,
    wait: release,
    write: (text) => {
      release()
      add(text)
      focus()
    },
    focus,
    ready,
    takeBack,
    stop,
  }))
}
