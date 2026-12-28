import { dropChats, readChats, shelveChats, takeShelvedChats, writeChat } from "@airdesign/live"
import { useEffect, useRef, useState } from "react"
import type { AiraChat, AiraEvent } from "@/aira/aira-loop"
import {
  droppedChats,
  newestOfEach,
  readSavedChat,
  restoredChat,
  saveStep,
  savedChat,
  type SaveQueue,
  type SavedChat,
} from "@/aira/aira-history"

export type ChatStore = {
  readonly list: (deck: string) => Promise<unknown[]>
  readonly put: (deck: string, chat: SavedChat) => Promise<void>
  readonly drop: (deck: string, ids?: readonly string[]) => Promise<void>
  readonly take: (deck: string) => unknown[]
  readonly shelve: (deck: string, chats: readonly SavedChat[]) => void
}

export const deviceChats: ChatStore = {
  list: readChats,
  put: writeChat,
  drop: dropChats,
  take: (deck) => takeShelvedChats(deck),
  shelve: (deck, chats) => shelveChats(deck, chats),
}

const saveEvery = 1000

type Pending = { readonly chat: AiraChat; readonly timer: ReturnType<typeof setTimeout> }

type Open = { readonly id: string; readonly started: number }

function newestFirst(chats: readonly SavedChat[]): readonly SavedChat[] {
  return [...chats].sort((one, two) => two.updated - one.updated)
}

export function useChatHistory({
  deck,
  now,
  mint,
  store,
  onRestore,
  empty,
}: {
  deck: string
  now: () => number
  mint: () => string
  store: ChatStore
  onRestore: (chat: AiraChat) => void
  empty: () => boolean
}) {
  const [chats, setChats] = useState<readonly SavedChat[]>([])
  const [openId, setOpenId] = useState("")
  const [read, setRead] = useState(false)
  const open = useRef<Open | null>(null)
  const queue = useRef<SaveQueue>({ writing: false, next: [] })
  const kept = useRef<readonly SavedChat[]>([])
  const unwritten = useRef(new Map<string, SavedChat>())
  const restore = useRef(onRestore)
  const isEmpty = useRef(empty)
  const keep = useRef<(chat: SavedChat) => void>(() => undefined)
  const pending = useRef<Pending | undefined>(undefined)
  const settle = useRef<() => void>(() => undefined)

  useEffect(() => {
    restore.current = onRestore
    isEmpty.current = empty
  })

  function opened(next: Open) {
    open.current = next
    setOpenId(next.id)
  }

  function listed(next: readonly SavedChat[]) {
    kept.current = newestFirst(next)
    setChats(kept.current)
  }

  function write(chat: SavedChat | null) {
    if (chat === null) return
    void store
      .put(deck, chat)
      .then(
        () => {
          if (unwritten.current.get(chat.id) === chat) unwritten.current.delete(chat.id)
        },
        () => undefined,
      )
      .then(() => {
        const step = saveStep(queue.current, { type: "written" })
        queue.current = step.queue
        write(step.write)
      })
  }

  function queued(chat: SavedChat) {
    unwritten.current.set(chat.id, chat)
    const step = saveStep(queue.current, { type: "changed", chat })
    queue.current = step.queue
    write(step.write)
  }

  useEffect(() => {
    keep.current = queued
  })

  useEffect(() => {
    const save = () => settle.current()
    const hide = () => {
      save()
      store.shelve(deck, [...unwritten.current.values()])
    }
    window.addEventListener("pagehide", hide)
    document.addEventListener("visibilitychange", save)
    return () => {
      save()
      window.removeEventListener("pagehide", hide)
      document.removeEventListener("visibilitychange", save)
    }
  }, [deck, store])

  useEffect(() => {
    let live = true
    const readAll = (raw: readonly unknown[]) =>
      raw.flatMap((value) => {
        const chat = readSavedChat(value, deck)
        return chat === undefined ? [] : [chat]
      })
    void store
      .list(deck)
      .catch(() => [])
      .then((raw) => {
        if (!live) return
        const shelved = readAll(store.take(deck))
        const read = newestOfEach([...readAll(raw), ...shelved])
        for (const chat of read) if (shelved.includes(chat)) keep.current(chat)
        const newest = newestFirst(read)[0]
        setRead(true)
        kept.current = newestFirst([...read.filter((chat) => chat.id !== open.current?.id), ...kept.current])
        setChats(kept.current)
        if (newest !== undefined && open.current === null && isEmpty.current()) {
          opened({ id: newest.id, started: newest.started })
          restore.current(restoredChat(newest))
        }
      })
    return () => {
      live = false
    }
  }, [deck, store])

  function savePending() {
    if (pending.current !== undefined) remember(pending.current.chat)
  }

  function follow(chat: AiraChat, event?: Pick<AiraEvent, "type">) {
    if (event?.type === "tool-start") return
    if (event?.type !== "text") return remember(chat)
    const timer = pending.current?.timer ?? setTimeout(() => settle.current(), saveEvery)
    pending.current = { chat, timer }
  }

  function remember(chat: AiraChat, notifyAsked = false) {
    clearTimeout(pending.current?.timer)
    pending.current = undefined
    if (chat.exchanges.length === 0) return
    const current = open.current ?? { id: mint(), started: now() }
    if (open.current === null) opened(current)
    const asked = notifyAsked || kept.current.some((each) => each.id === current.id && each.notifyAsked === true)
    const saved = savedChat(chat, {
      id: current.id,
      started: current.started,
      updated: now(),
      ...(asked ? { notifyAsked: true } : {}),
    })
    const dropped = droppedChats([saved, ...kept.current.filter((each) => each.id !== saved.id)], saved.id)
    listed([saved, ...kept.current.filter((each) => each.id !== saved.id && !dropped.includes(each.id))])
    for (const id of dropped) unwritten.current.delete(id)
    if (dropped.length > 0) void store.drop(deck, dropped).catch(() => undefined)
    queued(saved)
  }

  useEffect(() => {
    settle.current = savePending
  })

  function start() {
    savePending()
    opened({ id: mint(), started: now() })
  }

  function pick(id: string): AiraChat | undefined {
    savePending()
    const found = kept.current.find((chat) => chat.id === id)
    if (found === undefined) return undefined
    opened({ id: found.id, started: found.started })
    return restoredChat(found)
  }

  const current = chats.find((chat) => chat.id === openId)
  const conversation = () => open.current ?? undefined
  return { read, chats, current, openId, conversation, follow, remember, start, pick }
}
