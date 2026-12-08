import { deckFormat } from "@airdesign/catalog"
import { useEffect, useState, useSyncExternalStore } from "react"

const reloadedKey = "airdesign.reloaded-for"

type Page = {
  readonly store: () => Pick<Storage, "getItem" | "setItem">
  readonly reload: () => void
}

const browserPage: Page = { store: () => sessionStorage, reload: () => window.location.reload() }

export function reloadOnce(page: Page = browserPage): boolean {
  try {
    const store = page.store()
    if (store.getItem(reloadedKey) === String(deckFormat)) return false
    store.setItem(reloadedKey, String(deckFormat))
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

type Newer = {
  newer(): boolean
  saved(): Promise<boolean>
  subscribe(listener: () => void): () => void
}

export function useNewerReload(deck: Newer, busy: boolean, page: Page = browserPage): boolean {
  const newer = useSyncExternalStore(deck.subscribe, deck.newer, deck.newer)
  const hands = useHands()
  const [stuck, setStuck] = useState(false)
  const waiting = newer && !stuck && !busy && !hands
  useEffect(() => {
    if (!waiting) return
    let live = true
    void deck.saved().then((kept) => {
      if (live && kept && !reloadOnce(page)) setStuck(true)
    })
    return () => {
      live = false
    }
  }, [waiting, deck, page])
  return stuck
}
