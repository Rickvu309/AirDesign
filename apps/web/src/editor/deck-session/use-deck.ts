import {
  createDoomDeck,
  httpDoomRemote,
  openDoomDeck,
  type DoomDeck,
  type DoomRemote,
  type DoomStorage,
} from "@airdesign/live"
import * as doom from "@airdesign/doom"
import { sameSlideView, warmDoomFonts } from "@airdesign/render"
import { redrawBlocks, refitBlocks } from "@airdesign/taste"
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react"
import { useDoomSlice, type LiveView } from "@/lib/doom-slice"
import { discardOpening } from "@/decks/discard-opening"
import { forgetOnceEdited, forgetOpeningDeck, noteOpeningDeck } from "@/lib/first-request"
import { reloadOnce } from "@/lib/newer-build"
import { leaveClosedVideo, type NewFile } from "@/lib/new-file"
import { loadDeckBlocks } from "./deck-blocks"
import { finishFigures } from "./figure-writes"
import { storedWrites } from "./stored-pictures"
import { tellDetach } from "./detach-told"
import { leaveDeck } from "./left-deck"
import { tellRefusal, toldDeck } from "./refusal-told"

export type EditorClient = Pick<
  DoomDeck,
  | "deck"
  | "view"
  | "server"
  | "pending"
  | "mint"
  | "push"
  | "undo"
  | "redo"
  | "newest"
  | "undoRun"
  | "redoRun"
  | "redoable"
  | "runTimes"
  | "reportScreenshots"
  | "reportSelection"
  | "screenshotsWanted"
  | "subscribe"
  | "status"
  | "caught"
  | "notices"
  | "rebuildNotice"
  | "clearNotices"
  | "role"
  | "lost"
  | "newer"
  | "saved"
>

export type FailedOpening = {
  readonly status: "failed"
  readonly why: "connection" | "server"
  readonly onTryAgain: () => void
}

export type Opening =
  | FailedOpening
  | { readonly status: "loading" }
  | { readonly status: "missing" }
  | { readonly status: "full" }
  | { readonly status: "signed-out" }
  | { readonly status: "newer" }
  | { readonly status: "ready"; readonly deck: DoomDeck; readonly id: string }

export type OpenOptions = {
  readonly source?: "aira"
  readonly start?: NewFile
  readonly remote?: DoomRemote
  readonly storage?: DoomStorage
  readonly mint?: () => string
  readonly arrived?: (id: string) => void
  readonly made?: (deck: DoomDeck) => void
  readonly measure?: () => doom.Measure | null
  readonly reload?: () => boolean
}

const sharedRemote = httpDoomRemote()
const openingFontWait = 1_000
type Refusal = Exclude<Awaited<ReturnType<typeof openDoomDeck>>, { readonly ok: true }>["refusal"]
const refusedAs: Partial<Record<Refusal, "signed-out" | "newer" | "full">> = {
  session: "signed-out",
  newer: "newer",
  limit: "full",
}

const storedRefit =
  (deck: string): doom.Refit =>
  (before, writes, after) => {
    const refit = refitBlocks(before, writes, after)
    return doom.isRefusal(refit) ? refit : storedWrites(deck, after, refit)
  }

const storedRedraw =
  (deck: string): typeof redrawBlocks =>
  (fold, roots) => {
    const redrawn = redrawBlocks(fold, roots)
    return doom.isRefusal(redrawn) ? redrawn : storedWrites(deck, fold, redrawn)
  }

export function useDoomDeck(id: string | null, options: OpenOptions = {}): Opening {
  const [opening, setOpening] = useState<Opening>({ status: "loading" })
  const remote = options.remote ?? sharedRemote
  const [retry, setRetry] = useState<{ readonly deck?: string }>({})
  const latest = useRef(options)
  useEffect(() => {
    latest.current = options
  })
  useEffect(() => {
    let current = true
    const stop = new AbortController()
    const fresh = id === null
    const mint = latest.current.mint ?? crypto.randomUUID.bind(crypto)
    const { storage, source, start } = latest.current
    const deck = id ?? retry.deck ?? mint()
    if (fresh) noteOpeningDeck(deck)
    const fail = (why: FailedOpening["why"], again: { readonly deck?: string } = { deck }) =>
      setOpening({
        status: "failed",
        why,
        onTryAgain: () => {
          setOpening({ status: "loading" })
          setRetry(again)
        },
      })
    const failed = (error: unknown) => {
      if (current) fail(error instanceof TypeError && !("status" in error) ? "connection" : "server")
      if (!(error instanceof TypeError)) throw error
    }
    const kept = {
      ...(storage === undefined ? {} : { storage }),
      ...(source === undefined ? {} : { source }),
      ...(start === undefined ? {} : { start }),
      measure: () => latest.current.measure?.() ?? null,
      refit: storedRefit(deck),
      redraw: storedRedraw(deck),
    }
    void (fresh ? createDoomDeck(remote, deck, kept) : openDoomDeck(remote, deck, kept)).then(async (opened) => {
      if (!current) {
        if (fresh) void discardOpening(deck)
        return
      }
      if (!opened.ok) {
        if (opened.refusal === "newer" && (latest.current.reload ?? reloadOnce)()) return
        if (fresh && leaveClosedVideo(start, opened.refusal)) return
        const status = refusedAs[opened.refusal]
        if (status !== undefined || !fresh) {
          setOpening({ status: status ?? "missing" })
          return
        }
        if (opened.refusal === "deck") forgetOpeningDeck(deck)
        fail("server", opened.refusal === "deck" ? {} : { deck })
        return
      }
      if (fresh) {
        latest.current.arrived?.(deck)
        latest.current.made?.(opened.deck)
        if (start?.product !== "motion") forgetOpeningDeck(deck)
      }
      forgetOnceEdited(opened.deck)
      void opened.deck.sync()
      let gone = false
      void opened.deck.follow(stop.signal).then((followed) => {
        if (followed !== "gone") return
        gone = true
        if (current) setOpening({ status: "missing" })
      })
      const view = opened.deck.view()
      const slides = doom.slidesOf(view).map((slide) => slide.id)
      await warmDoomFonts(document, view, slides, openingFontWait).catch(() => undefined)
      void loadDeckBlocks(view).catch(() => undefined)
      const unheard = opened.deck.subscribe(() => void loadDeckBlocks(opened.deck.view()).catch(() => undefined))
      stop.signal.addEventListener("abort", unheard)
      if (!current || gone) return
      const told = toldDeck(opened.deck, tellRefusal, tellDetach, finishFigures)
      stop.signal.addEventListener("abort", () => leaveDeck(told))
      finishFigures(told)
      setOpening({ status: "ready", deck: told, id: deck })
    }, failed)
    return () => {
      current = false
      stop.abort()
    }
  }, [id, remote, retry])
  return opening
}

export function useDoomView(client: LiveView) {
  return useSyncExternalStore(client.subscribe, client.view, client.view)
}

const wholeView = (view: doom.Doom) => view

export function useSlideLive(client: LiveView, slide: doom.NodeId): doom.Doom {
  const same = useCallback((held: doom.Doom, next: doom.Doom) => sameSlideView(held, next, slide), [slide])
  return useDoomSlice(client, wholeView, same)
}

const deckSize = (view: doom.Doom) => doom.deckOf(view).size

export function useDeckSize(client: LiveView): ReturnType<typeof doom.deckOf>["size"] {
  return useDoomSlice(client, deckSize)
}
