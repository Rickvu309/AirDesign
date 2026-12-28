import type { Product } from "@airdesign/doom"
import { useEffect, useRef, useState, type RefObject } from "react"
import type { Attachment } from "@/aira/aira-attachments"
import type { AiraChat, AiraExchange } from "@/aira/aira-loop"
import { filmPaused } from "@/aira/aira-resume"
import type { useAiraFiles } from "@/aira/use-aira-files"
import { airaCopy } from "@/copy/aira-copy"
import { useOnline } from "@/lib/newer-build"

function sentSources({ history, requestAt = 0 }: AiraChat) {
  const content = history[requestAt]?.content
  if (content === undefined || typeof content === "string") return []
  return content.flatMap((block) => (block.type === "image" || block.type === "document" ? [block] : []))
}

export function lostFiles({ exchanges, openingSources, history, requestAt = history.length }: AiraChat) {
  const last = exchanges.at(-1)
  const lost = last?.files !== undefined && openingSources === undefined && requestAt === history.length
  return lost ? last.asked : undefined
}

export function returnedRequest(product: Product, chat: AiraChat) {
  const last = chat.exchanges.at(-1)
  if (product !== "motion" || last?.end !== "stopped" || last.pageClosed === true) return undefined
  if (last.runs.length > 0 || (last.others ?? []).length > 0) return undefined
  const sources = chat.openingSources ?? sentSources(chat)
  const files = (last.files ?? []).flatMap((details, index): Attachment[] => {
    const source = sources[index]
    return source === undefined ? [] : [{ details, source }]
  })
  const added = last.steps.flatMap((step) => (step.kind === "added" ? [step.text] : []))
  const text = [last.asked, ...added].filter((words) => words !== "").join("\n\n")
  return { text, files, whole: files.length === (last.files ?? []).length }
}

type Composer = {
  readonly field: RefObject<HTMLTextAreaElement | null>
  readonly setDraft: (text: string) => void
  readonly attached: Pick<ReturnType<typeof useAiraFiles>, "giveBack" | "setError">
}

export function useFilmReturn(product: Product, last: AiraExchange | undefined, goOn: () => void, composer: Composer) {
  const online = useOnline()
  const wasOnline = useRef(online)
  const lostHere = useRef<AiraExchange | undefined>(undefined)
  const cameBack = useRef(false)
  const [due, setDue] = useState<AiraExchange>()
  const latest = useRef({ last, goOn })
  useEffect(() => {
    latest.current = { last, goOn }
  })
  useEffect(() => {
    const back = online && !wasOnline.current
    wasOnline.current = online
    const { last: exchange, goOn: go } = latest.current
    if (back && exchange !== undefined && exchange === lostHere.current) go()
    else cameBack.current = back
  }, [online])
  useEffect(() => {
    if (due !== undefined && latest.current.last === due) latest.current.goOn()
  }, [due])
  function finished(chat: AiraChat) {
    const exchange = chat.exchanges.at(-1)
    lostHere.current = exchange?.end === "connection-lost" && filmPaused(product, exchange) ? exchange : undefined
    if (cameBack.current) setDue(lostHere.current)
    cameBack.current = false
    const returned = composer.field.current?.value === "" ? returnedRequest(product, chat) : undefined
    if (returned === undefined) return
    composer.setDraft(returned.text)
    composer.attached.giveBack(returned.files)
    if (!returned.whole) composer.attached.setError(airaCopy.reattachFiles)
  }
  return { connected: online || product !== "motion", finished }
}
