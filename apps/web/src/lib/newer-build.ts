import { deckFormat } from "@airdesign/catalog"
import { staleBuild } from "@airdesign/live"
import { useEffect, useState, useSyncExternalStore } from "react"

const reloadedKey = "airdesign.reloaded-for"
const safeMomentWait = 10 * 60_000

type Page = {
  readonly store: () => Pick<Storage, "getItem" | "setItem">
  readonly reload: () => void
  readonly build: () => string
}

const entryOf = (doc: Document): string => doc.querySelector('script[type="module"][src]')?.getAttribute("src") ?? ""

const browserPage: Page = {
  store: () => sessionStorage,
  reload: () => window.location.reload(),
  build: () => entryOf(document),
}

export function reloadOnce(page: Page = browserPage): boolean {
  const build = `${String(deckFormat)} ${page.build()}`
  try {
    const left = (page.store().getItem(reloadedKey) ?? "").split("\n")
    if (left.includes(build)) return false
    page.store().setItem(reloadedKey, [...left.slice(-19), build].join("\n"))
  } catch {
    return false
  }
  page.reload()
  return true
}

const editable = (target: EventTarget | null): boolean =>
  target instanceof HTMLElement &&
  (target.isContentEditable || target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)

function useHands(): boolean {
  const [held, setHeld] = useState(false)
  const [typing, setTyping] = useState(() => editable(document.activeElement))
  useEffect(() => {
    const press = () => setHeld(true)
    const lift = () => setHeld(false)
    const focus = (event: FocusEvent) => setTyping(editable(event.target))
    const blur = (event: FocusEvent) => setTyping(editable(event.relatedTarget))
    window.addEventListener("pointerdown", press, true)
    window.addEventListener("pointerup", lift, true)
    window.addEventListener("pointercancel", lift, true)
    window.addEventListener("focusin", focus, true)
    window.addEventListener("focusout", blur, true)
    return () => {
      window.removeEventListener("pointerdown", press, true)
      window.removeEventListener("pointerup", lift, true)
      window.removeEventListener("pointercancel", lift, true)
      window.removeEventListener("focusin", focus, true)
      window.removeEventListener("focusout", blur, true)
    }
  }, [])
  return held || typing
}

type Stale = Pick<typeof staleBuild, "stale" | "subscribe" | "mark">

type ChunkWindow = EventTarget & {
  readonly document: Document
  readonly navigator: { readonly onLine: boolean }
  readonly location: { readonly href: string }
  fetch(path: string, init: RequestInit): Promise<Response>
}

export async function servedBuild(win: ChunkWindow = window): Promise<"newer" | "same" | "none"> {
  const own = entryOf(win.document)
  if (own === "") return "none"
  try {
    const page = await win.fetch(win.location.href, { cache: "no-store" })
    if (!page.ok || page.headers.get("content-type")?.includes("text/html") !== true) return "none"
    return (await page.text()).includes(own) ? "same" : "newer"
  } catch {
    return "none"
  }
}

export function watchChunks(win: ChunkWindow = window, built: Stale = staleBuild): void {
  if (entryOf(win.document) === "") return
  let asking = false
  win.addEventListener("vite:preloadError", () => {
    if (asking || built.stale() || !win.navigator.onLine) return
    asking = true
    void servedBuild(win)
      .then((served) => {
        if (served === "newer") built.mark()
      })
      .finally(() => {
        asking = false
      })
  })
}

const onLine = () => navigator.onLine

function watchOnLine(changed: () => void) {
  window.addEventListener("online", changed)
  window.addEventListener("offline", changed)
  return () => {
    window.removeEventListener("online", changed)
    window.removeEventListener("offline", changed)
  }
}

export const useOnline = (): boolean => useSyncExternalStore(watchOnLine, onLine, () => true)

type Newer = {
  newer(): boolean
  saved(): Promise<boolean>
  subscribe(listener: () => void): () => void
}

export function useNewerReload(
  deck: Newer,
  busy: boolean,
  page: Page = browserPage,
  built: Stale = staleBuild,
): boolean {
  const newer = useSyncExternalStore(deck.subscribe, deck.newer, deck.newer)
  const stale = useSyncExternalStore(built.subscribe, built.stale, built.stale)
  const online = useOnline()
  const hands = useHands()
  const [refused, setRefused] = useState(false)
  const [late, setLate] = useState(false)
  const wanted = (newer || stale) && online
  const waiting = wanted && !refused && !busy && !hands
  useEffect(() => {
    if (!waiting) return
    let live = true
    void deck.saved().then((kept) => {
      if (live && kept && !reloadOnce(page)) setRefused(true)
    })
    return () => {
      live = false
    }
  }, [waiting, deck, page])
  useEffect(() => {
    if (!wanted) return
    const wait = setTimeout(() => setLate(true), safeMomentWait)
    return () => clearTimeout(wait)
  }, [wanted])
  return refused || late
}
