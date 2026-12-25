import { findDesigns } from "../design-set/design-set.js"
import { fitting } from "../design-set/fitting.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import {
  altOf,
  askJson,
  field,
  type Found,
  listOf,
  mostBytes,
  nameOf,
  onHost,
  type PicturesFound,
  type PictureSource,
  searchNet,
  side,
} from "./source.js"

export const textureHost = "dl.polyhaven.org"
const listKept = 86_400_000
const listWait = 2_000
const textureId = /^[\w-]{1,80}$/

type Texture = { readonly id: string; readonly name: string; readonly words: string; readonly taken: number }

type Listed =
  | { readonly ok: true; readonly textures: readonly Texture[] }
  | Extract<PicturesFound, { readonly ok: false }>

const textureName = (name: string) => altOf(`${name}, a seamless texture`)
const strings = (value: unknown) => listOf(value).filter((each) => typeof each === "string")

function texturesOf(json: unknown): readonly Texture[] {
  if (typeof json !== "object" || json === null) return []
  return Object.entries(json).flatMap(([id, about]) => {
    const name = nameOf(field(about, "name"))
    if (!textureId.test(id) || name === "") return []
    const words = [name, ...strings(field(about, "tags")), ...strings(field(about, "categories"))]
    return [{ id, name, words: words.join(" "), taken: side(field(about, "download_count")) ?? 0 }]
  })
}

async function found(net: PinnedNet, { id, name }: Texture, over?: AbortSignal): Promise<Found | undefined> {
  const answer = await askJson(net, `https://api.polyhaven.com/files/${id}`, over)
  if (!answer.ok) return undefined
  const flat = field(answer.json, "Diffuse")
  for (const [size, pixels] of [
    ["2k", 2048],
    ["1k", 1024],
  ] as const) {
    const file = field(field(flat, size), "jpg")
    const image = onHost(field(file, "url"), textureHost)
    if (image === undefined || (side(field(file, "size")) ?? mostBytes) >= mostBytes) continue
    return {
      image: image.href,
      preview: `https://cdn.polyhaven.com/asset_img/thumbs/${id}.png?width=400&height=400`,
      width: pixels,
      height: pixels,
      alt: textureName(name),
      credit: "Texture from Poly Haven",
      licence: "CC0",
      page: `https://polyhaven.com/a/${id}`,
    }
  }
  return undefined
}

export function texturePictures(now: () => number, net: PinnedNet = searchNet, wait = listWait): PictureSource {
  let held: { readonly textures: readonly Texture[]; readonly until: number } | undefined
  let asking: Promise<Listed> | undefined
  const fetched = async (): Promise<Listed> => {
    const answer = await askJson(net, "https://api.polyhaven.com/assets?t=textures", undefined)
    if (!answer.ok) return answer
    const textures = texturesOf(answer.json)
    if (textures.length === 0) return { ok: false, refusal: "server" }
    held = { textures, until: now() + listKept }
    return { ok: true, textures }
  }
  const listed = async (): Promise<Listed> => {
    if (held !== undefined && held.until > now()) return { ok: true, textures: held.textures }
    asking ??= fetched().finally(() => {
      asking = undefined
    })
    return asking
  }
  const late = async (): Promise<Listed> => {
    await new Promise((done) => setTimeout(done, wait).unref())
    return { ok: false, refusal: "server" }
  }
  return async ({ query, count }, over) => {
    const designs = findDesigns("texture", query, count)
    const list = await (designs.length === 0 ? listed() : Promise.race([listed(), late()]))
    const havens = fitting(list.ok ? list.textures : [], query)
    const chosen = [havens, designs]
      .flatMap((fitted) => fitted.map((each, rank) => ({ ...each, rank })))
      .toSorted((left, right) => right.fit - left.fit || left.rank - right.rank)
      .slice(0, count)
    const photos = await Promise.all(
      chosen.map(({ item }) => ("image" in item ? { ...item, alt: textureName(item.alt) } : found(net, item, over))),
    )
    if (!list.ok && photos.length === 0) return list
    return { ok: true, photos: photos.filter((photo) => photo !== undefined), missing: !list.ok }
  }
}
