import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Button } from "@/components/ui/button"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { connectChatHost, parentLine, type ChatHost, type HostContext, type HostState, type Viewed } from "./chat-host"
import { chatAssets, chatDoomRemote } from "./chat-remote"
import { DeckView, OpeningDeck, type Shell } from "./deck-view"
import { newestCopy } from "./newest-copy"

const quietHeight = 96

const unconnected: HostState = { shown: undefined, context: {} }
const stillUnconnected = () => unconnected
const nothingToWatch = () => () => undefined

function useHostLook({ theme, styles, displayMode, safeAreaInsets }: HostContext) {
  useLayoutEffect(() => {
    const root = document.documentElement
    if (theme !== undefined) {
      root.dataset.hostTheme = theme
      root.style.colorScheme = theme
    }
    const variables = Object.entries(styles?.variables ?? {})
    for (const [name, value] of variables) root.style.setProperty(name, value)
    return () => {
      delete root.dataset.hostTheme
      root.style.removeProperty("color-scheme")
      for (const [name] of variables) root.style.removeProperty(name)
    }
  }, [theme, styles])
  const { top: above = 0, bottom: covered = 0 } = (displayMode === "fullscreen" ? safeAreaInsets : undefined) ?? {}
  useLayoutEffect(() => {
    document.documentElement.style.setProperty("--deck-view-above", `${String(above)}px`)
    document.documentElement.style.setProperty("--deck-view-covered", `${String(covered)}px`)
  }, [above, covered])
}

function NoDeck() {
  return (
    <div className="deck-view flex h-dvh items-center justify-center px-6 text-sm text-(--deck-view-quiet)">
      {deckViewCopy.noDeck}
    </div>
  )
}

function RestingPill({ onUse }: { readonly onUse: () => void }) {
  return (
    <div role="status" className="deck-view deck-view-outdated" data-view-resting>
      {deckViewCopy.resting}
      <Button
        type="button"
        variant="link"
        size="bare"
        onClick={() => {
          onUse()
          document.querySelector("main")?.focus({ preventScroll: true })
        }}
      >
        {deckViewCopy.useThisView}
      </Button>
    </div>
  )
}

export function ChatDeckView() {
  const [chat, setChat] = useState<ChatHost | null>(null)
  const [copy] = useState(() => newestCopy())
  const resting = useSyncExternalStore(copy.subscribe, copy.resting)
  const viewed = useRef<Viewed>(null)

  useEffect(() => {
    const stop = new AbortController()
    void connectChatHost(parentLine(), stop.signal).then(
      (connected) => {
        if (!stop.signal.aborted) setChat(connected)
      },
      (error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) throw error
      },
    )
    return () => stop.abort()
  }, [])

  const { shown, context } = useSyncExternalStore(chat?.subscribe ?? nothingToWatch, chat?.state ?? stillUnconnected)
  useHostLook(context)

  const remote = useMemo(() => (chat === null ? null : chatDoomRemote(chat, copy)), [chat, copy])
  const source = useMemo(() => (chat === null ? undefined : chatAssets(chat)), [chat])
  const { displayMode, availableDisplayModes, safeAreaInsets } = context
  const canFullscreen = availableDisplayModes?.includes("fullscreen") ?? false
  const tellModel = chat?.tellModel
  const fitHeight = useCallback(
    (height: number) => chat?.sizeTo({ width: Math.ceil(window.innerWidth), height }),
    [chat],
  )
  const shell = useMemo<Shell>(
    () =>
      chat === null
        ? {}
        : {
            openLink: chat.openLink,
            fitHeight,
            displayMode,
            canFullscreen,
            requestDisplayMode: chat.requestDisplayMode,
            safeAreaInsets,
            closed: chat.closed,
            resting,
            ...(tellModel === undefined
              ? {}
              : {
                  tellModel: (next: Viewed) => {
                    viewed.current = next
                    if (!resting) tellModel(next)
                  },
                }),
            ...(chat.say === undefined ? {} : { say: chat.say }),
          },
    [chat, fitHeight, tellModel, resting, displayMode, canFullscreen, safeAreaInsets],
  )

  useEffect(() => {
    if (chat === null || shown !== null) return
    fitHeight(quietHeight)
  }, [chat, fitHeight, shown])

  const deck = shown?.deck
  const rev = shown?.rev
  useEffect(() => {
    if (chat === null || deck === undefined || rev === undefined) return
    const leave = copy.join(deck, rev)
    chat.closed.addEventListener("abort", leave, { once: true })
    return () => {
      chat.closed.removeEventListener("abort", leave)
      leave()
    }
  }, [chat, copy, deck, rev])

  useEffect(() => tellModel?.(resting ? null : viewed.current), [tellModel, resting])

  if (remote === null || shown === undefined) return <OpeningDeck />
  if (shown === null) return <NoDeck />
  return (
    <>
      <DeckView key={shown.deck} shown={shown} remote={remote} shell={shell} source={source} />
      {resting && <RestingPill onUse={copy.take} />}
    </>
  )
}
