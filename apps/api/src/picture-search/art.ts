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
  type PictureAsk,
  type PicturesFound,
  type PictureSource,
  searchAgent,
  searchNet,
  shaped,
  side,
} from "./source.js"

export const chicagoHost = "www.artic.edu"
export const clevelandHost = "openaccess-cdn.clevelandart.org"
const asked = "24"
const widest = 1686
const previewWidth = 400
const grey = 3
const leastSide = 1000
const flat = /print|painting|textile|drawing|watercolor|photograph|book|poster/i
const pictureId = /^[0-9a-f-]{36}$/

const large = ({ width, height }: Found) => Math.max(width, height) >= leastSide

const lined = (...parts: readonly string[]) => parts.filter((part) => part !== "").join(", ")

type Work = { readonly found: Found; readonly key: string; readonly late: boolean }

function fromChicago(raw: unknown, words: readonly string[]): Work | undefined {
  const picture = field(raw, "image_id")
  const id = side(field(raw, "id"))
  const width = side(field(field(raw, "thumbnail"), "width"))
  const height = side(field(field(raw, "thumbnail"), "height"))
  const title = altOf(field(raw, "title"))
  if (typeof picture !== "string" || !pictureId.test(picture)) return undefined
  if (id === undefined || width === undefined || height === undefined || field(raw, "is_public_domain") !== true)
    return undefined
  const shown = Math.min(width, widest)
  const at = (wide: number) =>
    `https://${chicagoHost}/iiif/2/${picture}/full/${String(Math.min(wide, width))},/0/default.jpg`
  const maker = nameOf(field(raw, "artist_title"))
  const kind = nameOf(field(raw, "artwork_type_title"))
  const made = nameOf(field(raw, "date_display"))
  const named = words.some((word) => `${title} ${kind}`.toLowerCase().includes(word))
  return {
    key: maker === "" ? String(id) : `${maker} ${title} ${made}`,
    late: Number(field(raw, "colorfulness") ?? grey) < grey || (!flat.test(kind) && !named),
    found: {
      image: at(shown),
      preview: at(previewWidth),
      width: shown,
      height: Math.round((height * shown) / width),
      alt: altOf(field(field(raw, "thumbnail"), "alt_text")) || title,
      credit: `${lined(maker, title, made)}. Art Institute of Chicago`,
      licence: "CC0",
      page: `https://${chicagoHost}/artworks/${String(id)}`,
    },
  }
}

function fromCleveland(raw: unknown): Found | undefined {
  const images = field(raw, "images")
  const print = field(images, "print")
  const web = field(images, "web")
  const chosen = (side(field(print, "filesize")) ?? mostBytes) < mostBytes ? print : web
  const image = onHost(field(chosen, "url"), clevelandHost)
  const preview = onHost(field(web, "url"), clevelandHost)
  const page = onHost(field(raw, "url"), "clevelandart.org")
  const width = side(field(chosen, "width"))
  const height = side(field(chosen, "height"))
  if (image === undefined || preview === undefined || page === undefined || width === undefined || height === undefined)
    return undefined
  if (field(raw, "share_license_status") !== "CC0") return undefined
  const title = altOf(field(raw, "title"))
  const maker = nameOf(field(listOf(field(raw, "creators"))[0], "description"))
  return {
    image: image.href,
    preview: preview.href,
    width,
    height,
    alt: lined(title, altOf(field(raw, "technique"))),
    credit: `${lined(maker, title, nameOf(field(raw, "creation_date")))}. Cleveland Museum of Art`,
    licence: "CC0",
    page: page.href,
  }
}

async function chicago(net: PinnedNet, { query }: PictureAsk, over?: AbortSignal): Promise<PicturesFound> {
  const search = new URLSearchParams({
    q: query,
    "query[term][is_public_domain]": "true",
    fields: "id,title,artist_title,date_display,image_id,artwork_type_title,thumbnail,is_public_domain,colorfulness",
    limit: asked,
  })
  const answer = await askJson(net, `https://api.artic.edu/api/v1/artworks/search?${search}`, over, {
    "AIC-User-Agent": searchAgent,
  })
  if (!answer.ok) return answer
  const words = query.toLowerCase().split(/\s+/)
  const works = listOf(field(answer.json, "data")).flatMap((raw) => fromChicago(raw, words) ?? [])
  const sorted = works
    .filter(({ found }) => large(found))
    .toSorted((left, right) => Number(left.late) - Number(right.late))
  const seen = new Set<string>()
  const once = sorted.filter(({ key }) => !seen.has(key) && seen.add(key))
  return { ok: true, photos: once.map(({ found }) => found) }
}

async function cleveland(net: PinnedNet, { query }: PictureAsk, over?: AbortSignal): Promise<PicturesFound> {
  const search = new URLSearchParams({
    q: query,
    cc0: "1",
    has_image: "1",
    limit: asked,
    fields: "title,creators,creation_date,technique,images,url,share_license_status",
  })
  const answer = await askJson(net, `https://openaccess-api.clevelandart.org/api/artworks/?${search}`, over)
  if (!answer.ok) return answer
  return { ok: true, photos: listOf(field(answer.json, "data")).flatMap((raw) => fromCleveland(raw) ?? []) }
}

const byTurns = <Item>(left: readonly Item[], right: readonly Item[]): readonly Item[] =>
  Array.from({ length: Math.max(left.length, right.length) }, (_, at) => [left[at], right[at]])
    .flat()
    .filter((item) => item !== undefined)

export const artPictures =
  (net: PinnedNet = searchNet): PictureSource =>
  async (ask, over) => {
    const [first, second] = await Promise.all([chicago(net, ask, over), cleveland(net, ask, over)])
    if (!first.ok && !second.ok) return first
    const works = byTurns(first.ok ? first.photos : [], second.ok ? second.photos : [])
    return {
      ok: true,
      photos: works.filter((work) => large(work) && shaped(work, ask)),
    }
  }
