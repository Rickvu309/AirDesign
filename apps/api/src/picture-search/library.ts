import type { PinnedNet } from "../platform/pinned-net.js"
import { bareWords } from "./bare.js"
import {
  altOf,
  askJson,
  byTurns,
  field,
  type Found,
  listOf,
  onHost,
  type PictureSource,
  type PicturesFound,
  searchNet,
  ranked,
  shaped,
  side,
  termsOf,
  unreleased,
  wordsOf,
} from "./source.js"
import { unmarked } from "./world.js"

export const libraryHost = "isorepublic.com"
const asked = "30"
const taggedNude = "3794,3765"
const enough = 6
const mostShorter = 3
const longestSide = 5_200
const shortestSide = 1_400

const pairsOf = (words: readonly string[]) =>
  words.length < 3 ? [] : words.slice(1, mostShorter + 1).map((word, at) => `${words[at]!} ${word}`)

function saysWhole(title: string, text: string): boolean {
  const said = wordsOf(title)
  const starts = (word: string) => said.some((each) => each.startsWith(word))
  const words = termsOf(text)
  return words.some(starts) && words.every((word) => starts(word) || !said.some((each) => each.includes(word)))
}

function sizeOf(raw: unknown) {
  const url = onHost(field(raw, "source_url"), libraryHost)
  const width = side(field(raw, "width"))
  const height = side(field(raw, "height"))
  return url === undefined || width === undefined || height === undefined ? undefined : { url, width, height }
}

function photoOf(raw: unknown, text: string): Found | undefined {
  const page = onHost(field(raw, "link"), libraryHost)
  const title = altOf(unmarked(field(field(raw, "title"), "rendered")))
  const [media] = listOf(field(field(raw, "_embedded"), "wp:featuredmedia"))
  const sizes = field(field(media, "media_details"), "sizes")
  const image = ["2048x2048", "full"]
    .map((name) => sizeOf(field(sizes, name)))
    .find((size) => size !== undefined && Math.max(size.width, size.height) <= longestSide)
  const preview = sizeOf(field(sizes, "medium")) ?? sizeOf(field(sizes, "medium_large"))
  if (page === undefined || image === undefined || preview === undefined || !saysWhole(title, text)) return undefined
  if (Math.max(image.width, image.height) < shortestSide || bareWords(title) !== undefined) return undefined
  return {
    image: image.url.href,
    preview: preview.url.href,
    width: image.width,
    height: image.height,
    alt: title,
    credit: "Photo from ISO Republic",
    licence: `CC0, ${unreleased}`,
    page: page.href,
  }
}

export const libraryPhotos =
  (net: PinnedNet = searchNet): PictureSource =>
  async (ask, over) => {
    const search = async (text: string): Promise<PicturesFound> => {
      const about = new URLSearchParams({
        search: text,
        per_page: asked,
        orderby: "relevance",
        media_tags_exclude: taggedNude,
        _embed: "wp:featuredmedia",
        _fields: "link,title,_links,_embedded",
      })
      const answer = await askJson(net, `https://${libraryHost}/wp-json/wp/v2/photo_post?${about}`, over)
      if (!answer.ok) return answer
      const photos = listOf(answer.json).flatMap((raw) => photoOf(raw, text) ?? [])
      return { ok: true, photos: photos.filter((photo) => shaped(photo, ask)) }
    }
    const words = wordsOf(ask.query)
    if (words.length === 0) return { ok: true, photos: [] }
    const whole = words.join(" ")
    const alone = words.length < 2 ? [] : words.slice(0, mostShorter)
    const rounds = words.length < 3 ? [[whole, ...alone]] : [[whole, ...pairsOf(words)], alone]
    const kept = new Map<string, Found>()
    let missing = false
    for (const round of rounds) {
      if (kept.size >= Math.min(enough, ask.count)) break
      const found = await Promise.all(round.map(search))
      const [refused] = found.filter((each) => !each.ok)
      if (refused !== undefined && kept.size === 0 && found.every((each) => !each.ok)) return refused
      missing ||= refused !== undefined
      for (const photo of byTurns(...found.map((each) => (each.ok ? each.photos : [])))) kept.set(photo.page, photo)
    }
    return { ok: true, photos: ranked([...kept.values()], ask.query), missing }
  }
