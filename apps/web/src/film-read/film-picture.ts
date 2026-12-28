import { photoViewPath } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { prepareDoomFonts } from "@airdesign/render"
import { filmMedia } from "./film-media"
import { type AnyFilm, filmOf, readFilm } from "./read-film"
import { layersReader } from "./read-layers"

const smallWait = 4000

type Picture = {
  readonly address: string
  readonly width: number
  readonly height: number
  readonly whole: boolean
}

function smallMedia(deck: string) {
  const { media, ...rest } = filmMedia(deck)
  return {
    ...rest,
    media: async (asset: string): Promise<Blob> => {
      const file = await fetch(photoViewPath(deck, asset, "large"), { signal: AbortSignal.timeout(smallWait) })
        .then((small) => (small.ok ? small.blob() : null))
        .catch(() => null)
      return file?.type.startsWith("image/") === true ? file : media(asset)
    },
  }
}

function asFile(image: ImageBitmap, as: ImageEncodeOptions): Promise<Blob> {
  const sheet = new OffscreenCanvas(image.width, image.height)
  sheet.getContext("bitmaprenderer")?.transferFromImageBitmap(image)
  return sheet.convertToBlob(as)
}

async function drawn(deck: string, view: doom.Doom): Promise<Picture | null> {
  const { filmPicture, layersShot } = await import("@airdesign/film/layers")
  const slides = doom.slidesOf(view).map(({ id }) => id)
  const fonts = await prepareDoomFonts(document, view, slides, [], true)
  if (typeof fonts === "string") return null
  try {
    const film = filmOf(readFilm(view, layersReader(layersShot, fonts.measure, new Map())))
    const picture = film && (await filmPicture({ film, ...smallMedia(deck) }))
    if (picture === null) return null
    const { image, whole } = picture
    const { width, height } = image
    const file = await asFile(image, { type: "image/webp", quality: 0.9 })
    return { address: URL.createObjectURL(file), width, height, whole }
  } finally {
    fonts.release()
  }
}

export async function filmCover(deck: string, film: AnyFilm, short: number): Promise<Blob | null> {
  const { filmPicture } = await import("@airdesign/film/layers")
  const picture = await filmPicture({ film, ...filmMedia(deck), short })
  if (picture === null || !picture.whole) return null
  return asFile(picture.image, { type: "image/png" })
}

type Held = { readonly rev: number; readonly picture: Promise<Picture | null> }

export function picturesInLine(draw: typeof drawn): typeof drawn {
  let line: Promise<unknown> = Promise.resolve()
  const held = new Map<string, Held>()
  return (deck, view) => {
    const { rev } = view
    const was = held.get(deck)
    if (was !== undefined && was.rev >= rev) return was.picture
    const isNewest = () => held.get(deck) === mine
    const picture = line.then(() => (isNewest() ? draw(deck, view) : null)).catch(() => null)
    const mine: Held = { rev, picture }
    held.set(deck, mine)
    line = picture.then((now) => {
      if (now?.whole !== true && isNewest()) held.delete(deck)
    })
    return picture
  }
}

export const filmPictureOf = picturesInLine(drawn)
