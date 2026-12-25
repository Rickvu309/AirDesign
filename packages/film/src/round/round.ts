import { Box3, MeshDepthMaterial, MeshPhysicalMaterial, MirroredRepeatWrapping, type Texture, Vector3 } from "three"
import type { Material } from "../film.js"
import { blankPaper, type Draw, pixelsIn } from "../photo/picture.js"
import { textureOf } from "../photo/skins.js"
import type { Solid } from "../photo/solid.js"
import { allOf, type Sources, wholeOf } from "../photo/sources.js"
import { circleIn, type Found } from "./circle.js"
import type { Picture } from "./edges.js"

export type RoundPhoto = {
  readonly map: Texture
  readonly picture: Picture
  readonly found: Found
  readonly texels: number
}

const longest = 2048
const looked = 900
const trusted = 0.5

const middleOf = ({ width, height }: Picture): Found => ({
  x: 0.5,
  y: height / width / 2,
  r: 0.42 * Math.min(1, height / width),
  sure: 0,
  edge: null,
})

export async function roundOf(material: Material, sources: Sources): Promise<Solid> {
  const { from } = material
  const [photo, steady] = await allOf<readonly [ImageBitmap, ImageBitmap | null]>(
    [wholeOf(material, sources), "shot" in from ? sources.steady(from.shot, from.beat) : null],
    (each) => each?.close(),
  )
  const sized = (most: number) => {
    const scale = Math.min(1, most / Math.max(photo.width, photo.height))
    return [Math.round(photo.width * scale), Math.round(photo.height * scale)] as const
  }
  const canvas = new OffscreenCanvas(...sized(longest))
  const pen = canvas.getContext("2d")!
  pen.fillStyle = blankPaper
  pen.fillRect(0, 0, canvas.width, canvas.height)
  pen.imageSmoothingQuality = "high"
  pen.drawImage(photo, 0, 0, canvas.width, canvas.height)
  const picture = steady === null ? pixelsIn(canvas, ...sized(looked)) : pixelsIn(steady, steady.width, steady.height)
  photo.close()
  steady?.close()
  const map = textureOf(canvas)
  map.wrapS = MirroredRepeatWrapping
  map.wrapT = MirroredRepeatWrapping
  const found = circleIn(picture)
  const skin = new MeshPhysicalMaterial()
  const shade = new MeshDepthMaterial()
  return {
    skin,
    shade,
    flesh: null,
    card: null,
    meshes: [],
    sheet: true,
    world: null,
    screen: {
      texture: map,
      paint(draw: Draw) {
        draw(pen, 0, 0, canvas.width, canvas.height)
      },
    },
    round: {
      map,
      picture,
      found: found !== null && found.sure >= trusted ? found : middleOf(picture),
      texels: canvas.width,
    },
    fit: 1,
    tall: 1,
    foot: -1,
    top: 1,
    box: new Box3(new Vector3(-1, -1, -0.01), new Vector3(1, 1, 0.01)),
    free() {
      for (const held of [skin, shade, map]) held.dispose()
    },
  }
}
