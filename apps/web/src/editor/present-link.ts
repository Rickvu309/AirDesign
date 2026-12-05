import { presentPagePath, presentRoutes, shareRoutes } from "@airdesign/catalog"
import { useEffect, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { presentCopy } from "@/copy/present-copy"
import { post } from "@/decks/deck-request"

export type PresentLinkState = { readonly owner: boolean; readonly token: string | null }

const copiedMilliseconds = 1800

async function peopleOf(deck: string): Promise<PresentLinkState | undefined> {
  try {
    const people = shareRoutes.people.result(await post(shareRoutes.people.path, { deck }))
    if (!people.ok) return undefined
    return { owner: people.role === "owner", token: people.present ?? null }
  } catch {
    return undefined
  }
}

async function turned(deck: string, on: boolean): Promise<string | null | undefined> {
  try {
    const answer = presentRoutes.link.result(await post(presentRoutes.link.path, { deck, on }))
    return answer.ok ? answer.token : undefined
  } catch {
    return undefined
  }
}

export const presentUrl = (token: string) => `${window.location.origin}${presentPagePath(token)}`

function writeLater(url: Promise<string | undefined>) {
  const clipboard = typeof navigator === "undefined" ? undefined : navigator.clipboard
  if (clipboard === undefined) return
  if (typeof ClipboardItem !== "undefined" && typeof clipboard.write === "function") {
    const text = url.then((found) => {
      if (found === undefined) throw new Error("no link")
      return new Blob([found], { type: "text/plain" })
    })
    void clipboard.write([new ClipboardItem({ "text/plain": text })]).catch(() => undefined)
    return
  }
  void url.then((found) => (found === undefined ? undefined : clipboard.writeText(found))).catch(() => undefined)
}

export function usePresentLink(deck: string | null) {
  const [state, setState] = useState<PresentLinkState | null>(null)
  const [copied, setCopied] = useState(false)
  const timer = useRef<number | undefined>(undefined)
  const asked = useRef<string | null>(null)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const load = () => {
    if (deck === null || asked.current === deck) return
    asked.current = deck
    void peopleOf(deck).then((found) => {
      if (found === undefined) asked.current = null
      else setState(found)
    })
  }

  const copy = () => {
    if (deck === null) return
    const known = state?.token ?? null
    const minted = known === null ? turned(deck, true) : Promise.resolve(known)
    writeLater(minted.then((token) => (typeof token === "string" ? presentUrl(token) : undefined)))
    void minted.then((token) => {
      if (typeof token !== "string") {
        toast.refusal(presentCopy.linkRefused)
        return
      }
      setState({ owner: true, token })
      setCopied(true)
      window.clearTimeout(timer.current)
      timer.current = window.setTimeout(() => setCopied(false), copiedMilliseconds)
    })
  }

  const off = () => {
    if (deck === null) return
    void turned(deck, false).then((token) => {
      if (token === null) setState({ owner: true, token: null })
      else toast.refusal(presentCopy.linkRefused)
    })
  }

  return { state, copied, load, copy, off }
}
