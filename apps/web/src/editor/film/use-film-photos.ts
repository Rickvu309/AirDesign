import { readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { placeMedia } from "@airdesign/live"
import { photoColors } from "@airdesign/taste"
import { useCallback, useEffect, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { picturePixels, rasterOf, readPicture } from "@/editing/picture-file"
import { type PictureKind, pictureKind } from "@/editing/picture-kind"
import { mediaUrl, readViews } from "@/editing/use-asset-urls"
import { sameIds, useDoomSlice } from "@/lib/doom-slice"
import { notePicturesComing } from "@/lib/first-request"
import { isSong } from "@/lib/song-file"
import type { EditorClient } from "../deck-session/index"
import { photoAsk, photoScreen } from "../photo-edit/index"
import { songForAira, songName } from "../film-sound/index"
import { posterOf, recordingFor } from "./film-recording"
import {
  castOf,
  castWrites,
  freeName,
  inOrder,
  isLifted,
  isWhole,
  type Material,
  materialId,
  materialIn,
  nameFor,
  wholePhoto,
  withCut,
} from "./film-photos"
import { cutOf } from "./photo-cut"
import { notesNow, type SwapEnd, swapInto, type SwapNote, withNotes, withoutParts } from "./screen-swap"
import { isPhotoCut, type PhotoCut, readFilm } from "@/film-read/read-film"

const words = filmCopy.photos
const drawnSide = 1400
const nameMs = { screen: 4_000, unsure: 12_000 }

export type ComingPhoto = {
  readonly kind: "screen" | "photo" | "recording"
  readonly key: number
  readonly name: string
  readonly url: string
  readonly file: File
  readonly cutting: boolean
}
type Recorded = Pick<ComingPhoto, "key" | "name" | "url" | "file">
type Working = ComingPhoto & { readonly stop: AbortController }
type Shown = { readonly screen: boolean; readonly name: string | null }

const materialWrite = (view: doom.Doom, id: string, value: Material): doom.Write => ({
  node: doom.deckNode(view)!.id,
  prop: doom.filmWriteKey(`material.${id}`),
  value,
})

const pixelsOf = (bytes: Uint8Array) => picturePixels(bytes).catch(() => undefined)

const numberOf = (view: doom.Doom, slide: doom.NodeId | undefined) =>
  doom
    .slidesOf(view)
    .filter((each) => doom.propOf(each, "skipped") !== true)
    .findIndex(({ id }) => id === slide) + 1

async function shownOn(deck: string, photo: string, kind: PictureKind, signal: AbortSignal): Promise<Shown> {
  const guess = { screen: kind === "screen", name: null }
  const asset = kind === "photo" ? undefined : readStoredPicture(photo)
  if (kind === "photo" || asset === undefined) return guess
  const answer = await photoScreen(deck, asset, AbortSignal.any([signal, AbortSignal.timeout(nameMs[kind])]))
  if (!answer.ok) return guess
  return { screen: kind === "screen" ? answer.lines > 0 : answer.screen, name: answer.name }
}

const readPhoto = async (file: Blob) => {
  try {
    const picture = await readPicture(file)
    return typeof picture === "string" ? picture : await rasterOf(picture, drawnSide)
  } catch {
    return "unread"
  }
}

const opened = async (file: Blob) => {
  const picture = await readPhoto(file)
  return [picture, typeof picture === "string" ? "photo" : await pictureKind(picture.bytes)] as const
}

export function useFilmPhotos(
  client: EditorClient,
  deck: string,
  tell: {
    readonly say: (text: string) => void
    readonly used: (slide: doom.NodeId) => void
    readonly landed: (slide: doom.NodeId) => void
    readonly look: (node: doom.NodeId) => void
  },
) {
  const [coming, setComing] = useState<readonly Working[]>([])
  const [recorded, setRecorded] = useState<readonly Recorded[]>([])
  const [opening, setOpening] = useState(0)
  const [cutting, setCutting] = useState<ReadonlySet<string>>(new Set())
  const [swapping, setSwapping] = useState<ReadonlySet<doom.NodeId>>(new Set())
  const [queued, setQueued] = useState(0)
  const [notes, setNotes] = useState<readonly SwapNote[]>([])
  const notesIn = useCallback((view: doom.Doom) => notesNow(view, notes), [notes])
  const trueNotes = useDoomSlice(client, notesIn, sameIds)
  const turn = useRef<Promise<unknown>>(Promise.resolve())
  const next = useRef(0)
  const left = useRef(new AbortController())
  const files = useRef(new Map<string, readonly File[]>())
  const underway = useRef(new Set<number>())
  const latest = useRef(tell)
  useEffect(() => {
    latest.current = tell
  })
  useEffect(() => {
    const leaving = new AbortController()
    left.current = leaving
    return () => leaving.abort()
  }, [client])

  const film = () => {
    const { wide, cuts } = readFilm(client.view())
    return { wide, cuts: cuts.filter(isPhotoCut) }
  }
  const push = (writes: readonly doom.Write[], refused: string = words.unused) => {
    if (client.role() === "can-view") return false
    const pushed = writes.length === 0 || client.push(writes).ok
    if (!pushed) toast.refusal(refused)
    return pushed
  }

  const use = (cut: PhotoCut, id: string) => {
    const { wide } = film()
    const material = materialIn(wide, id)
    if (material !== undefined && push(castWrites(cut, castOf(wide, cut.kept), { id, material })))
      latest.current.used(cut.slide)
  }

  const useEverywhere = (id: string) => {
    const { wide, cuts } = film()
    const material = materialIn(wide, id)
    if (material === undefined) return
    if (push(cuts.flatMap((cut) => castWrites(cut, castOf(wide, cut.kept), { id, material }))))
      latest.current.say(words.everyShot(material.name))
  }

  const recolored = (id: string, was: Material | undefined, material: Material, except?: doom.NodeId) =>
    film()
      .cuts.filter(({ slide, kept }) => slide !== except && kept.actors[0]?.cast === id)
      .flatMap((cut) => castWrites(cut, { id, material: was }, { id, material }))

  const land = (id: string, brought: Material, slide: doom.NodeId | undefined, was: string | undefined) => {
    const { wide, cuts } = film()
    const held = materialIn(wide, id)
    const taken = doom.materialsOf(wide).map(([, { name }]) => name)
    const material =
      held === undefined
        ? { ...brought, name: freeName(brought.name, taken) }
        : isWhole(held) && !isWhole(brought)
          ? { ...held, ...brought }
          : held
    const cut = cuts.find((each) => each.slide === slide)
    const lead = cut === undefined ? undefined : castOf(wide, cut.kept)
    const shown = cut !== undefined && lead !== undefined && lead.id === was
    const writes = shown ? castWrites(cut, lead, { id, material }) : []
    const added =
      material === held ? [] : [materialWrite(client.view(), id, material), ...recolored(id, held, material, slide)]
    if (!push([...added, ...writes], words.full)) return
    latest.current.say(shown ? words.placed(material.name, numberOf(client.view(), slide)) : words.added(material.name))
    if (shown) latest.current.landed(cut.slide)
  }

  const lifting = async (name: string, asset: string, bytes: Uint8Array, screen: boolean, signal: AbortSignal) => {
    const { wide } = film()
    const held = materialIn(wide, materialId(asset))
    if (held !== undefined && (screen || !isWhole(held))) return held
    const pixels = await pixelsOf(bytes)
    const lifted = pixels !== undefined && isLifted(pixels)
    const whole = wholePhoto(name, asset, photoColors(pixels ?? []), lifted)
    if (screen || !isWhole(whole)) return whole
    const cut = await cutOf(photoAsk(deck), asset, signal)
    if (signal.aborted) return whole
    if (typeof cut === "string") {
      if (film().cuts.length > 0) toast.refusal(cut === "failed" ? words.notCut : words.whole)
      return whole
    }
    return withCut(whole, cut.asset, (await colorsIn(cut.asset)) ?? whole.colors)
  }

  const colorsIn = async (asset: string) => {
    const bytes = (await readViews(deck, [asset])).get(asset)
    const pixels = bytes === undefined ? undefined : await pixelsOf(bytes)
    return pixels === undefined ? undefined : photoColors(pixels)
  }

  const settled = (key: number) => {
    underway.current.delete(key)
    setTimeout(() => {
      if (underway.current.size === 0) notePicturesComing(deck, false)
    })
  }

  const arriving = (thing: Omit<Working, "cutting">) => {
    const { key, url } = thing
    underway.current.add(key)
    notePicturesComing(deck, true)
    setComing((held) => [...held, { ...thing, cutting: false }].toSorted((one, other) => one.key - other.key))
    return {
      change: (now: Partial<ComingPhoto>) =>
        setComing((held) => held.map((each) => (each.key === key ? { ...each, ...now } : each))),
      gone: () => {
        URL.revokeObjectURL(url)
        underway.current.delete(key)
        setComing((held) => held.filter((each) => each.key !== key))
      },
    }
  }

  const bring = async (
    file: File,
    slide: doom.NodeId | undefined,
    before: Promise<void>,
    pass: () => void,
    lost?: () => void,
  ) => {
    const key = next.current++
    const { wide, cuts } = film()
    const cut = cuts.find((each) => each.slide === slide)
    const was = cut === undefined ? undefined : castOf(wide, cut.kept).id
    const stop = new AbortController()
    const signal = AbortSignal.any([stop.signal, left.current.signal])
    setOpening((now) => now + 1)
    const [picture, kind] = await opened(file).finally(() => setOpening((now) => now - 1))
    if (signal.aborted) return
    if (typeof picture === "string") {
      lost?.()
      toast.refusal(words.refused[picture])
      return
    }
    const own = nameFor(file.name, kind !== "photo")
    const name = own ?? (kind === "photo" ? words.yours : words.screen)
    const url = mediaUrl(picture.bytes) ?? ""
    const { change, gone } = arriving({ key, name, kind: kind === "photo" ? "photo" : "screen", url, file, stop })
    latest.current.say(words.adding(name))
    try {
      const asset = await placeMedia(deck, picture.bytes, signal, "own").catch(() => undefined)
      if (signal.aborted) return
      if (asset === undefined) {
        lost?.()
        toast.refusal(words.refused.unsent)
        return
      }
      const shown = await shownOn(deck, asset, kind, signal)
      if (signal.aborted) return
      if (!shown.screen) {
        change({ kind: "photo", cutting: true })
        void before.then(pass)
      }
      const called = own ?? (shown.screen ? (shown.name ?? words.screen) : words.yours)
      const material = await lifting(called, asset, picture.bytes, shown.screen, signal)
      if (shown.screen) await before
      if (signal.aborted) return
      const id = materialId(asset)
      files.current.set(id, [...(files.current.get(id) ?? []), file])
      land(id, material, slide, was)
      settled(key)
    } finally {
      gone()
    }
  }

  const record = async (file: File): Promise<string | undefined> => {
    const stop = new AbortController()
    const signal = AbortSignal.any([stop.signal, left.current.signal])
    const song = isSong(file)
    const name = song ? songName(file.name) : (nameFor(file.name, true) ?? words.recording)
    const key = next.current++
    const { change, gone } = arriving({ key, name, kind: "recording", url: "", file, stop })
    latest.current.say(words.adding(name))
    const { signal: away } = left.current
    const poster = song ? Promise.resolve(null) : posterOf(file, away)
    const first = poster.then((picture) => (picture === null ? "" : URL.createObjectURL(picture)))
    void first.then((url) => change({ url }))
    let keeps = false
    try {
      const kept = await (song ? songForAira : recordingFor)(deck, file, signal)
      if (signal.aborted) return undefined
      if ("told" in kept) {
        settled(key)
        if (song) toast.refusal(filmCopy.sound.rights)
        keeps = true
        void first.then((url) => {
          away.addEventListener("abort", () => URL.revokeObjectURL(url), { once: true })
          if (url !== "")
            setRecorded((held) => [
              ...held.filter(({ file: { name, size } }) => name !== file.name || size !== file.size),
              { key, name, url, file },
            ])
        })
        return kept.told
      }
      toast.refusal(kept.refusal)
      return undefined
    } finally {
      stop.abort()
      if (!keeps) void first.then(URL.revokeObjectURL)
      gone()
    }
  }

  const swapScreen = (node: doom.NodeId, file: File): Promise<SwapEnd> => {
    const { signal } = left.current
    setQueued((all) => all + 1)
    const swapped = turn.current.then(() => swap(node, file, signal)).finally(() => setQueued((all) => all - 1))
    turn.current = swapped.catch(() => {})
    return swapped
  }

  const swap = async (node: doom.NodeId, file: File, signal: AbortSignal): Promise<SwapEnd> => {
    if (client.role() === "can-view" || signal.aborted) return "failed"
    setSwapping((all) => new Set(all).add(node))
    latest.current.say(filmCopy.screens.swapping)
    try {
      const picture = await readPhoto(file)
      if (typeof picture === "string") {
        toast.refusal(words.refused[picture])
        return "failed"
      }
      const asset = await placeMedia(deck, picture.bytes, signal, "own").catch(() => undefined)
      if (signal.aborted) return "failed"
      if (asset === undefined) {
        toast.refusal(words.refused.unsent)
        return "failed"
      }
      return await swapInto(client, node, asset, signal, (fresh) => setNotes((all) => withNotes(all, fresh)))
    } finally {
      setSwapping((all) => new Set([...all].filter((each) => each !== node)))
    }
  }

  const lift = async (id: string) => {
    const from = materialIn(film().wide, id)?.from
    if (from === undefined || !("media" in from) || cutting.has(id)) return
    const { signal } = left.current
    setCutting((all) => new Set(all).add(id))
    try {
      const cut = await cutOf(photoAsk(deck), from.media, signal)
      if (signal.aborted) return
      if (typeof cut === "string") {
        toast.refusal(cut === "failed" ? words.notCut : words.whole)
        return
      }
      const colors = await colorsIn(cut.asset)
      const now = materialIn(film().wide, id)
      if (signal.aborted || now === undefined || !isWhole(now)) return
      const material = withCut(now, cut.asset, colors ?? now.colors)
      push([materialWrite(client.view(), id, material), ...recolored(id, now, material)])
    } finally {
      setCutting((all) => new Set([...all].filter((each) => each !== id)))
    }
  }

  return {
    coming: coming as readonly ComingPhoto[],
    recorded,
    busy: opening > 0 || queued > 0 || coming.length > 0,
    cutting,
    add: (files: readonly File[], slide: doom.NodeId | undefined, lost?: () => void) => {
      let before = Promise.resolve()
      for (const [at, file] of inOrder(files).entries()) {
        const earlier = before
        before = new Promise((pass) => {
          void bring(file, at === 0 ? slide : undefined, earlier, pass, lost).finally(() => earlier.then(pass))
        })
      }
    },
    record,
    swapping,
    swapScreen,
    notes: trueNotes,
    answer: (note: SwapNote, act: boolean) => {
      setNotes((all) => withoutParts(all, note.parts))
      const [now] = notesNow(client.view(), [note])
      if (!act || now === undefined || now.kind === "lost") return
      if (now.kind === "out") push(now.parts.map(({ node }) => ({ node, prop: "hidden", value: null })))
      latest.current.look(now.parts[0]!.node)
    },
    stop: (key: number) => {
      coming.find((each) => each.key === key)?.stop.abort()
      settled(key)
      setComing((held) => held.filter((each) => each.key !== key))
    },
    remove: (id: string): readonly File[] => {
      const node = doom.deckNode(client.view())!.id
      if (!push([{ node, prop: doom.filmWriteKey(`material.${id}`), value: null }])) return []
      const gone = files.current.get(id) ?? []
      files.current.delete(id)
      return gone
    },
    use,
    useEverywhere,
    lift: (id: string) => void lift(id),
  }
}

export type FilmPhotos = ReturnType<typeof useFilmPhotos>
