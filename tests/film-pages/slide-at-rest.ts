import { sampleAssetUrl, sampleSlides } from "../../apps/web/src/samples/sample-slides.ts"
import { pictureAsset } from "../../apps/web/src/samples/slides/picture-crop.ts"
import { hexOf } from "../../packages/film/src/flat/hex.ts"
import { painterOf } from "../../packages/film/src/flat/painter.ts"
import type { FlatShot } from "../../packages/film/src/flat/shot.ts"
import { facesIn, openTypeface } from "../../packages/film/src/flat/typeface.ts"
import { iconId, iconsIn, imagesIn } from "../../packages/film/src/flat/wants.ts"
import { hardLayers } from "../../packages/film/src/testing/hard-layers.ts"
import { paintedIcon } from "../../packages/render/src/icon-nodes.ts"
import { shownSlides } from "../../packages/render/src/testing/shown-slide.tsx"

const size = { w: 1920, h: 1080 }
type Slides = typeof sampleSlides
let photo = ""
const photoUrl = () => photo
let shown: Pick<FlatShot, "layers" | "ground"> | null = null
const host = shownSlides(document.body.appendChild(document.createElement("div")))
const white = { kind: "solid", color: hexOf([255, 255, 255]), opacity: 1 } as const

async function show(name: keyof Slides | null) {
  if (photo === "") {
    const picture = new Image()
    picture.src = sampleAssetUrl(pictureAsset)!
    await picture.decode()
    const sheet = new OffscreenCanvas(picture.naturalWidth, picture.naturalHeight)
    sheet.getContext("2d")!.drawImage(picture, 0, 0)
    photo = URL.createObjectURL(await sheet.convertToBlob())
  }
  const look = {
    name: name ?? "hard",
    size,
    width: innerWidth,
    assetUrl: photoUrl,
    tell: ({ nodes, background }: { nodes: FlatShot["layers"]; background: readonly FlatShot["ground"][] }) => {
      shown = { layers: nodes, ground: background[0] ?? null }
    },
  }
  if (name === null) host.layers({ ...look, painted: { nodes: hardLayers(pictureAsset), background: [white] } })
  else host.deck({ ...look, deck: sampleSlides[name].doom, slide: sampleSlides[name].slides[0]! })
}

async function flat(width: number, height: number) {
  const shot: FlatShot = { id: "rest", beats: 1, size, motion: {}, camera: [], ...shown! }
  const files = new Map<string, Uint8Array>()
  for (const family of facesIn(shot.layers).keys()) {
    const file = await fetch(decodeURIComponent(family.replace("airdesign-face-", "")))
    files.set(family, new Uint8Array(await file.arrayBuffer()))
  }
  const pictures = new Map<string, ImageBitmap>()
  for (const id of imagesIn(shot)) pictures.set(id, await createImageBitmap(await (await fetch(photo)).blob()))
  const icons = new Map()
  for (const id of iconsIn(shot)) {
    const [name, tint] = id.split(" ")
    const drawn = await paintedIcon(name!, tint as `#${string}`)
    if (drawn?.kind === "line") icons.set(id, { shapes: drawn.nodes })
  }
  const canvas = new OffscreenCanvas(width, height)
  painterOf(
    shot,
    { sheet: (wide, high) => new OffscreenCanvas(wide, high), path: (d) => new Path2D(d) },
    {
      typeface: await openTypeface(files),
      pictures: (id) => {
        const source = pictures.get(id)
        return source === undefined ? undefined : { source, width: source.width, height: source.height }
      },
      icons: (name, tint) => icons.get(iconId(name, tint)),
    },
  ).draw(canvas.getContext("2d")!, { width, height }, { open: 0, close: 0, most: 1 })
  return canvas
}

const small = { width: 480, height: 270 }

function reduced(picture: CanvasImageSource) {
  const pen = new OffscreenCanvas(small.width, small.height).getContext("2d")!
  pen.imageSmoothingQuality = "high"
  pen.drawImage(picture, 0, 0, small.width, small.height)
  return pen.getImageData(0, 0, small.width, small.height).data
}

async function apart(png: string) {
  const screen = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob())
  const [one, other] = [screen, await flat(screen.width, screen.height)].map(reduced)
  const far = one!.filter((value, at) => Math.abs(value - other![at]!) > 24).length
  return far / one!.length
}

export const restTries = { show, apart }

Object.assign(window, { filmTries: restTries })
