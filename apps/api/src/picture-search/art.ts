import type { PinnedNet } from "../platform/pinned-net.js"
import { bareWork } from "./bare.js"
import { metWorks } from "./met.js"
import {
  altOf,
  askJson,
  bareLast,
  byTurns,
  field,
  type Found,
  isLarge,
  lined,
  listOf,
  mostBytes,
  nameOf,
  onHost,
  type PictureAsk,
  type PicturesFound,
  type PictureSource,
  pictureNet,
  searchNet,
  shaped,
  side,
} from "./source.js"

export const clevelandHost = "openaccess-cdn.clevelandart.org"
const asked = "24"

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
  const kind = nameOf(field(raw, "type"))
  const bare = bareWork(title, kind, [field(raw, "description"), field(raw, "did_you_know")].join(". "))
  if (bare === "people") return undefined
  return {
    image: image.href,
    preview: preview.href,
    width,
    height,
    alt: lined(title, altOf(field(raw, "technique"))),
    credit: `${lined(maker, title, nameOf(field(raw, "creation_date")))}. Cleveland Museum of Art`,
    licence: "CC0",
    page: page.href,
    ...(bare === undefined ? {} : { held: "bare" as const }),
  }
}

async function cleveland(net: PinnedNet, { query }: PictureAsk, over?: AbortSignal): Promise<PicturesFound> {
  const search = new URLSearchParams({
    q: query,
    cc0: "1",
    has_image: "1",
    limit: asked,
    fields: "title,creators,creation_date,technique,images,url,share_license_status,type,description,did_you_know",
  })
  const answer = await askJson(net, `https://openaccess-api.clevelandart.org/api/artworks/?${search}`, over)
  if (!answer.ok) return answer
  return { ok: true, photos: listOf(field(answer.json, "data")).flatMap((raw) => fromCleveland(raw) ?? []) }
}

export const artPictures =
  (net: PinnedNet = searchNet, headNet: PinnedNet = pictureNet): PictureSource =>
  async (ask, over) => {
    const [first, second] = await Promise.all([metWorks(net, headNet, ask, over), cleveland(net, ask, over)])
    if (!first.ok && !second.ok) return first
    const works = byTurns(first.ok ? first.photos : [], second.ok ? second.photos : [])
    return {
      ok: true,
      photos: bareLast(
        works.filter((work) => isLarge(work) && shaped(work, ask)),
        ask.query,
      ),
      missing: [first, second].some((each) => !each.ok || each.missing === true),
    }
  }
