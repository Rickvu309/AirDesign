import { photoViewPath } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { prepareDoomFonts } from "@airdesign/render"
import { filmMedia } from "./film-media"
import { filmOf, readFilm } from "./read-film"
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
    const sheet = new OffscreenCanvas(width, height)
    sheet.getContext("bitmaprenderer")?.transferFromImageBitmap(image)
    const file = await sheet.convertToBlob({ type: "image/webp", quality: 0.9 })
    return { address: URL.createObjectURL(file), width, height, whole }
  } finally {
    fonts.release()
  }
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
