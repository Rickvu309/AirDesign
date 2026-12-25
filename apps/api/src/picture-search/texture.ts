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
const textureId = /^[\w-]{1,80}$/

type Texture = { readonly id: string; readonly name: string; readonly words: string; readonly taken: number }

type Listed =
  | { readonly ok: true; readonly textures: readonly Texture[] }
  | Extract<PicturesFound, { readonly ok: false }>

const strings = (value: unknown) => listOf(value).filter((each) => typeof each === "string")

function texturesOf(json: unknown): readonly Texture[] {
  if (typeof json !== "object" || json === null) return []
  return Object.entries(json).flatMap(([id, about]) => {
    const name = nameOf(field(about, "name"))
    if (!textureId.test(id) || name === "") return []
    const words = [name, ...strings(field(about, "tags")), ...strings(field(about, "categories"))]
    return [{ id, name, words: ` ${words.join(" ").toLowerCase()}`, taken: side(field(about, "download_count")) ?? 0 }]
  })
}

function closest(textures: readonly Texture[], query: string): readonly Texture[] {
  const words = query
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter((word) => word !== "" && word !== "texture")
  const scored = textures.map((texture) => ({
    texture,
    score: words.filter((word) => texture.words.includes(` ${word}`)).length,
  }))
  const best = Math.max(0, ...scored.map(({ score }) => score))
  if (best === 0) return []
  return scored
    .filter(({ score }) => score === best)
    .map(({ texture }) => texture)
    .sort((left, right) => right.taken - left.taken)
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
      alt: altOf(`${name}, a seamless texture`),
      credit: "Texture from Poly Haven",
      licence: "CC0",
      page: `https://polyhaven.com/a/${id}`,
    }
  }
  return undefined
}

export function texturePictures(now: () => number, net: PinnedNet = searchNet): PictureSource {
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
  return async ({ query, count }, over) => {
    const list = await listed()
    if (!list.ok) return list
    const chosen = closest(list.textures, query).slice(0, count)
    const photos = await Promise.all(chosen.map((texture) => found(net, texture, over)))
    return { ok: true, photos: photos.filter((photo) => photo !== undefined) }
  }
}
