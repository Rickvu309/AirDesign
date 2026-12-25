import { deckRoutes } from "@airdesign/catalog"
import { useCallback, useEffect, useRef, useState, type RefObject } from "react"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import { sizesRequest } from "@/copy/sizes-copy"
import { post } from "@/decks/deck-request"
import { setHolding, type ListedDeck } from "@/decks/file-sets"
import { keepSizesAddress, sizesAddressOf } from "@/lib/slide-address"
import { places, type PlaceId, type Size } from "./ad-places"
import { sizeRows, type Asked, type SizeFile } from "./size-rows"

type SizesPhase = "pick" | "making" | "made"
type Files = { readonly decks: readonly SizeFile[]; readonly trash: readonly ListedDeck[] } | "loading" | "failed"

const quiet: AiraNow = { count: 0, end: undefined, answering: false, settled: true, others: [], unfinished: [] }
const replace = (address: string) => window.location.replace(address)
const all: ReadonlySet<PlaceId> = new Set(places.map(({ id }) => id))

const shows = (now: AiraNow, asked: Asked) => now.asked === asked.text && now.count === asked.after + 1

async function listedFiles(): Promise<Files> {
  try {
    const answer = deckRoutes.list.result(await post(deckRoutes.list.path, {}))
    return answer.ok ? { decks: answer.decks, trash: answer.trash } : "failed"
  } catch {
    return "failed"
  }
}

export function useEverySize({
  deck,
  size,
  remote,
  starts = false,
  onAgent,
  go = replace,
}: {
  readonly deck: string
  readonly size: Size
  readonly remote: RefObject<AiraRemote | null>
  readonly starts?: boolean
  readonly onAgent: () => void
  readonly go?: (address: string) => void
}) {
  const [open, setOpen] = useState(starts)
  const [files, setFiles] = useState<Files>("loading")
  const [picked, setPicked] = useState(all)
  const [choosing, setChoosing] = useState(false)
  const [asked, setAsked] = useState<Asked>()
  const [now, setNow] = useState(quiet)
  const [solo, setSolo] = useState<string>()
  const asks = useRef(0)

  const refresh = useCallback(async () => {
    const ask = ++asks.current
    const next = await listedFiles()
    if (ask !== asks.current) return
    setFiles((held) => (next === "failed" && typeof held !== "string" ? held : next))
  }, [])

  const onNow = useCallback((next: AiraNow) => {
    setNow(next)
    setAsked((held) => (held !== undefined && !held.seen && shows(next, held) ? { ...held, seen: true } : held))
  }, [])

  const watching = open || asked !== undefined
  const at = now.others.at(-1)
  const landed = at === undefined ? "" : `${at.deck} ${String(at.rev)}`
  useEffect(() => {
    if (!watching) return
    void refresh()
    const focused = () => void refresh()
    window.addEventListener("focus", focused)
    return () => window.removeEventListener("focus", focused)
  }, [watching, open, landed, now.end, refresh])

  useEffect(() => keepSizesAddress(window.history, window.location, open), [open])

  const set = typeof files === "string" ? undefined : setHolding(files.decks, deck, files.trash)
  const elsewhere = set?.first !== undefined && set.first.deck !== deck ? set.first.deck : undefined
  useEffect(() => {
    if (open && elsewhere !== undefined && now.settled) go(sizesAddressOf(elsewhere))
  }, [open, elsewhere, now.settled, go])

  const mine = asked !== undefined && shows(now, asked)
  const working = asked !== undefined && (!asked.seen || (mine && now.end === "working"))
  const cut = mine && !working && now.end !== "done"
  const first = { deck, size, doom: { rev: set?.first?.doom.rev ?? 0 } }
  const rows = sizeRows({
    set,
    first,
    asked: mine || working ? asked : undefined,
    working,
    at: mine ? at?.deck : undefined,
    unfinished: now.unfinished,
  })
  const phase: SizesPhase = working ? "making" : choosing || rows.made.length === 0 ? "pick" : "made"
  const wanted = rows.unmade.flatMap(({ place }) => (place !== undefined && picked.has(place.id) ? [place] : []))

  function make(finishing = false) {
    const again = rows.made.flatMap(({ place, state }) => (state === "missing" && place !== undefined ? [place] : []))
    const unfinished = rows.made.flatMap(({ file, state }) =>
      state === "unfinished" && file !== undefined ? [file.name] : [],
    )
    const asking = finishing ? again : wanted
    const text = sizesRequest(asking, finishing ? unfinished : [])
    const before = rows.made.flatMap(({ place }) => place?.id ?? [])
    setSolo(undefined)
    if (remote.current?.ask(text) !== true) {
      remote.current?.write(text)
      setOpen(false)
      onAgent()
      return
    }
    setAsked({ places: [...before, ...asking.map(({ id }) => id)], text, after: now.count, seen: false })
    setChoosing(false)
  }

  return {
    open,
    loading: files === "loading" || (open && elsewhere !== undefined),
    failed: files === "failed",
    phase,
    rows,
    first,
    picked,
    wanted: wanted.length,
    busy: !now.settled && !working,
    answering: working && now.answering,
    started: mine && at !== undefined,
    cut,
    stopped: cut && now.end === "stopped",
    solo,
    onNow,
    onSolo: setSolo,
    onOpen: (next: boolean) => {
      setOpen(next)
      setSolo(undefined)
      setChoosing(false)
    },
    onPick: (id: PlaceId) =>
      setPicked((held) => {
        const next = new Set(held)
        if (!next.delete(id)) next.add(id)
        return next
      }),
    onPickAll: (ids: readonly PlaceId[], on: boolean) =>
      setPicked((held) => new Set(on ? [...held, ...ids] : [...held].filter((id) => !ids.includes(id)))),
    onChoose: () => {
      setSolo(undefined)
      setPicked(all)
      setChoosing(true)
    },
    onMake: () => make(),
    onFinish: () => make(true),
    onStop: () => remote.current?.stop(),
    onRetry: () => {
      setFiles("loading")
      void refresh()
    },
    onAgent: () => {
      setOpen(false)
      onAgent()
    },
  }
}

export type EverySize = ReturnType<typeof useEverySize>
