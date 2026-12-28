import { fieldsOf } from "@/lib/fields-of"
import { readSavedChat, type SavedChat } from "@/aira/aira-history"

export type AiraTabs = {
  readonly tell: (chat: SavedChat) => void
  readonly claim: (chat: SavedChat) => Promise<boolean>
  readonly over: () => void
  readonly watched: (id: string) => Promise<boolean>
  readonly watch: (chat: SavedChat) => void
  readonly stop: () => void
  readonly answer: (question: string, text: string) => void
  readonly close: () => void
}

type Heard = {
  readonly chat: (chat: SavedChat, followed: boolean) => void
  readonly gone: (chat: SavedChat) => void
  readonly stop: () => void
  readonly answer: (question: string, text: string) => void
}

const lastWordWait = 500
const lookEvery = 1000

export const atWork = (chat: SavedChat): boolean => chat.exchanges.at(-1)?.end === "working"

export function airaTabs(deck: string, heard: Heard): AiraTabs | undefined {
  if (typeof BroadcastChannel === "undefined" || !("locks" in navigator)) return undefined
  const { locks } = navigator
  const line = new BroadcastChannel(`airdesign-aira-1:${deck}`)
  const nameOf = (id: string) => `${line.name}:${id}`
  let mine: { readonly id: string; readonly leave: () => void; open: boolean; last: SavedChat } | undefined
  let theirs: { readonly id: string; last: SavedChat } | undefined

  function letGo() {
    mine?.leave()
    mine = undefined
  }

  async function watched(id: string) {
    const { held = [] } = await locks.query().catch(() => ({ held: [] }))
    return held.some(({ name }) => name === nameOf(id))
  }

  function hold(chat: SavedChat, options: LockOptions = {}): Promise<boolean> {
    const left = new AbortController()
    const over = new Promise<void>((resolve) => left.signal.addEventListener("abort", () => resolve()))
    const held = { id: chat.id, leave: () => left.abort(), open: false, last: chat }
    return new Promise((resolve) => {
      if (options.ifAvailable !== true) mine = held
      void locks
        .request(nameOf(chat.id), options, (lock) => {
          const free = lock !== null && !left.signal.aborted && (mine === undefined || mine === held)
          resolve(free)
          if (!free) return undefined
          mine = held
          held.open = true
          if (atWork(held.last)) line.postMessage({ chat: held.last })
          return over
        })
        .catch(() => resolve(false))
    })
  }

  function watch(chat: SavedChat) {
    if (theirs?.id === chat.id) {
      theirs.last = chat
      return
    }
    const held = { id: chat.id, last: chat }
    theirs = held
    const look = async () => {
      if (theirs !== held) return
      if (await watched(chat.id)) return void setTimeout(look, lookEvery)
      setTimeout(() => {
        if (theirs !== held) return
        theirs = undefined
        heard.gone(held.last)
      }, lastWordWait)
    }
    void look()
  }

  line.onmessage = ({ data }: MessageEvent<unknown>) => {
    const { chat: sent, stop, answer, text } = fieldsOf(data) ?? {}
    if (mine !== undefined && stop === mine.id) heard.stop()
    if (mine !== undefined && typeof answer === "string" && typeof text === "string") heard.answer(answer, text)
    const chat = sent === undefined ? undefined : readSavedChat(sent, deck)
    if (chat === undefined || chat.id === mine?.id) return
    const followed = theirs?.id === chat.id
    if (followed && !atWork(chat)) theirs = undefined
    heard.chat(chat, followed)
  }

  return {
    tell(chat) {
      if (mine !== undefined && mine.id !== chat.id) letGo()
      if (mine === undefined) {
        if (atWork(chat)) void hold(chat)
        return
      }
      mine.last = chat
      if (mine.open && atWork(chat)) line.postMessage({ chat })
    },
    claim: (chat) => (mine === undefined ? hold(chat, { ifAvailable: true }) : Promise.resolve(false)),
    over() {
      if (mine !== undefined && !atWork(mine.last)) line.postMessage({ chat: mine.last })
      letGo()
    },
    watched,
    watch,
    stop: () => void (theirs !== undefined && line.postMessage({ stop: theirs.id })),
    answer: (question, text) => line.postMessage({ answer: question, text }),
    close() {
      letGo()
      theirs = undefined
      line.close()
    },
  }
}
