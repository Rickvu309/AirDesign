import * as doom from "@airdesign/doom"
import { placeMedia } from "@airdesign/live"
import { photoColors } from "@airdesign/taste"
import { useEffect, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import { picturePixels, rasterOf, readPicture } from "@/editing/picture-file"
import { mediaUrl, readViews } from "@/editing/use-asset-urls"
import type { EditorClient } from "../deck-session/index"
import { photoAsk } from "../photo-edit/index"
import {
  castOf,
  castWrites,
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
import { isPhotoCut, type PhotoCut, readFilm } from "./read-film"

const words = filmCopy.photos
const drawnSide = 1400

export type ComingPhoto = {
  readonly key: number
  readonly name: string
  readonly url: string
  readonly file: File
  readonly cutting: boolean
}
type Working = ComingPhoto & { readonly stop: AbortController }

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

const readPhoto = async (file: Blob) => {
  try {
    const picture = await readPicture(file)
    return typeof picture === "string" ? picture : await rasterOf(picture, drawnSide)
  } catch {
    return "unread"
  }
}

export function useFilmPhotos(
  client: EditorClient,
  deck: string,
  tell: {
    readonly say: (text: string) => void
    readonly used: (slide: doom.NodeId) => void
    readonly landed: (slide: doom.NodeId) => void
  },
) {
  const [coming, setComing] = useState<readonly Working[]>([])
  const [opening, setOpening] = useState(0)
  const [cutting, setCutting] = useState<ReadonlySet<string>>(new Set())
  const next = useRef(0)
  const left = useRef(new AbortController())
  const files = useRef(new Map<string, readonly File[]>())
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
    const material = held === undefined || (isWhole(held) && !isWhole(brought)) ? { ...held, ...brought } : held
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

  const lifting = async (name: string, asset: string, bytes: Uint8Array, signal: AbortSignal) => {
    const held = materialIn(film().wide, materialId(asset))
    if (held !== undefined && !isWhole(held)) return held
    const pixels = await pixelsOf(bytes)
    const whole = wholePhoto(name, asset, photoColors(pixels ?? []), pixels !== undefined && isLifted(pixels))
    if (!isWhole(whole)) return whole
    const cut = await cutOf(photoAsk(deck), asset, signal)
    if (signal.aborted) return whole
    if (typeof cut === "string") {
      toast.refusal(cut === "failed" ? words.notCut : words.whole)
      return whole
    }
    return withCut(whole, cut.asset, (await colorsIn(cut.asset)) ?? whole.colors)
  }

  const colorsIn = async (asset: string) => {
    const bytes = (await readViews(deck, [asset])).get(asset)
    const pixels = bytes === undefined ? undefined : await pixelsOf(bytes)
    return pixels === undefined ? undefined : photoColors(pixels)
  }

  const bring = async (file: File, slide: doom.NodeId | undefined) => {
    const { wide, cuts } = film()
    const cut = cuts.find((each) => each.slide === slide)
    const was = cut === undefined ? undefined : castOf(wide, cut.kept).id
    const stop = new AbortController()
    const signal = AbortSignal.any([stop.signal, left.current.signal])
    setOpening((now) => now + 1)
    const picture = await readPhoto(file).finally(() => setOpening((now) => now - 1))
    if (signal.aborted) return
    if (typeof picture === "string") {
      toast.refusal(words.refused[picture])
      return
    }
    const key = next.current++
    const name = nameFor(file.name)
    const url = mediaUrl(picture.bytes) ?? ""
    setComing((held) => [...held, { key, name, url, file, cutting: false, stop }])
    latest.current.say(words.adding(name))
    try {
      const asset = await placeMedia(deck, picture.bytes, signal, "own").catch(() => undefined)
      if (signal.aborted) return
      if (asset === undefined) {
        toast.refusal(words.refused.unsent)
        return
      }
      setComing((held) => held.map((each) => (each.key === key ? { ...each, cutting: true } : each)))
      const material = await lifting(name, asset, picture.bytes, signal)
      if (signal.aborted) return
      const id = materialId(asset)
      files.current.set(id, [...(files.current.get(id) ?? []), file])
      land(id, material, slide, was)
    } finally {
      URL.revokeObjectURL(url)
      setComing((held) => held.filter((each) => each.key !== key))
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
    busy: opening > 0 || coming.length > 0,
    cutting,
    add: (files: readonly File[], slide: doom.NodeId | undefined) => {
      for (const [at, file] of files.entries()) void bring(file, at === 0 ? slide : undefined)
    },
    stop: (key: number) => {
      coming.find((each) => each.key === key)?.stop.abort()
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
