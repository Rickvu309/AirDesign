import { checkFilm, cutsOf, type Film, type FilmShot, isFlat, sceneOf } from "./film.js"
import { later } from "./later.js"
import type { Media } from "./photo/sources.js"
import { drawerOf, type Icon, namedIcon } from "./play/drawer.js"

const longest = 15_000

type PictureSource = {
  readonly film: Film<FilmShot>
  readonly media: Media
  readonly face: Media
  readonly icon: Icon
  readonly short?: number
}
type FilmPicture = { readonly image: ImageBitmap; readonly whole: boolean }

export async function filmPicture({
  film,
  media,
  face,
  icon,
  short = 720,
}: PictureSource): Promise<FilmPicture | null> {
  checkFilm(film)
  const shots = cutsOf(film).flatMap(({ shot }) => (isFlat(shot) ? [shot] : []))
  if (shots.length === 0) return null
  const { promise, resolve } = later<ImageBitmap | null>()
  let whole = true
  const ask = () => drawer.ask({ kind: "picture", ask: { scene: sceneOf(film), id: 0, shots, short } })
  const drawer = drawerOf(
    { media, face, icon: namedIcon(icon) },
    (message) => {
      if (message.kind === "failed") whole = false
      if (message.kind === "still") resolve(message.image)
    },
    ask,
    () => resolve(null),
  )
  const late = setTimeout(() => resolve(null), longest)
  ask()
  try {
    const image = await promise
    return image && { image, whole }
  } finally {
    clearTimeout(late)
    drawer.close()
  }
}
