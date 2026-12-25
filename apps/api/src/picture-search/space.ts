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
  type PictureSource,
  searchNet,
  shaped,
  side,
} from "./source.js"

export const spaceHost = "images-assets.nasa.gov"
const longestSide = 4096
const shortestSide = 1000
const asked = "40"
const owned = /©|\(c\)|copyright/i
const outsiders =
  /\b(?:ESA|ESO|JAXA|CSA|ASI|CNES|DLR|ISRO|STScI|AURA|NOIRLab|Roscosmos|Hubble|Webb|Chandra|European (?:Space|Southern)|Copernicus|Maxar|DigitalGlobe|GeoEye|Planet Labs|Airbus|Creative Commons|CC BY)\b/
const firms =
  /\b(?:Space ?X|Boeing|Lockheed|Northrop|Grumman|Blue Origin|United Launch|ULA|Axiom|Sierra (?:Nevada|Space)|Orbital (?:Sciences|ATK)|Virgin|Firefly|Astrobotic|Intuitive Machines|Relativity Space|Getty|Reuters|Associated Press|AP|CfA|MSSS|SwRI|JHU\w*|APL|NOAA|USGS|USAF|Navy|Air Force|Army)\b/i
const bodies =
  /\b(?:Aero\w*|Technolog\w*|Labs?|Dynamics|Systems?|Inc|Corp\w*|LLC|Ltd|Company|Industries|Group|Media|News|Images|Imaging|Studios?|Univ\w*|UC|Institut\w*|Observator\w*|College|Museum|Society|Foundation|Agency|Team|Center for)\b/i
const marks = /\b(?:emblems?|insignias?|logo\w*|patch\w*|seal)\b/i
const reserved = /\b(?:emblem|insignia|logo|patch|symboli[sz]|represented by|reserved for use)/i
const telescopes = /hubble|webb|chandra/i
const credited =
  /\b(?:credits?|courtesy(?: of)?|provided by|(?:image|photo|photograph|picture)s? (?:taken )?by|(?:photo|photograph|image)(?=:)|photographer)\b([^.\n]{1,160})/gi
const ourName = /\bNational Aeronautics and Space Administration\b/gi
const ourWord =
  /^(?:NASA|NASA's|JPL|Caltech|GSFC|JSC|KSC|MSFC|ARC|LaRC|GRC|SSC|HQ|AFRC|DFRC|SVS|SDO|LRO|Goddard|Johnson|Kennedy|Marshall|Ames|Langley|Glenn|Stennis|Armstrong|Headquarters|Space|Flight|Research|Center|Jet|Propulsion|Laboratory|the|of)$/i
const person = /^\p{Lu}[\p{L}.'’-]*(?: \p{Lu}[\p{L}.'’-]*){1,3}$/u

function nasaMaker(maker: string): boolean {
  const cleaned = maker.replace(ourName, "NASA").replace(/[()"“”:]/g, " ")
  const ours = (part: string) => part.split(/[\s-]+/).every((word) => ourWord.test(word))
  const someone = (part: string) => person.test(part) && !bodies.test(part) && !firms.test(part)
  return cleaned.split(/[,;&]|\band\b/).every((group) => {
    const [first = "", ...others] = group.split("/").map((part) => part.trim())
    return /\b(?:NASA|JPL)\b/i.test(first) && ours(first) && others.every((part) => ours(part) || someone(part))
  })
}

function nasaOwn(makers: readonly string[], words: string): boolean {
  if (owned.test(words) || outsiders.test(`${makers.join(" ")} ${words}`)) return false
  if (![...words.matchAll(credited)].every(([, name = ""]) => nasaMaker(name))) return false
  return makers.length === 0 ? !firms.test(words) : makers.every(nasaMaker)
}

function photoOf(raw: unknown): Found | undefined {
  const [about] = listOf(field(raw, "data"))
  const id = field(about, "nasa_id")
  const makers = ["secondary_creator", "photographer"]
    .map((name) => nameOf(field(about, name)))
    .filter((name) => name !== "")
  const maker = makers[0] ?? ""
  const said = ["title", "description", "description_508"].map((name) => String(field(about, name) ?? "")).join(" ")
  if (typeof id !== "string" || telescopes.test(id) || !nasaOwn(makers, said)) return undefined
  if (marks.test(altOf(field(about, "title"))) || reserved.test(said)) return undefined
  const files = listOf(field(raw, "links")).flatMap((link) => {
    const url = onHost(field(link, "href"), spaceHost)
    const width = side(field(link, "width"))
    const height = side(field(link, "height"))
    if (url === undefined || width === undefined || height === undefined || !/\.(?:jpe?g|png)$/i.test(url.pathname))
      return []
    return [{ url, width, height, bytes: side(field(link, "size")) ?? 0 }]
  })
  const [largest] = files
    .filter(({ width, height, bytes }) => {
      const longest = Math.max(width, height)
      return bytes < mostBytes && longest >= shortestSide && longest <= longestSide
    })
    .sort((left, right) => right.width - left.width)
  const smallest = files.toSorted((left, right) => left.width - right.width)[0]
  if (largest === undefined || smallest === undefined) return undefined
  return {
    image: largest.url.href,
    preview: smallest.url.href,
    width: largest.width,
    height: largest.height,
    alt: altOf(field(about, "title")),
    credit: maker === "" ? "NASA" : /nasa/i.test(maker) ? maker : `NASA, ${maker}`,
    licence: "Public domain, but never as if NASA backs a product",
    page: `https://images.nasa.gov/details/${encodeURIComponent(id)}`,
  }
}

export const spacePhotos =
  (net: PinnedNet = searchNet): PictureSource =>
  async (ask, over) => {
    const search = new URLSearchParams({ q: ask.query, media_type: "image", page_size: asked })
    const answer = await askJson(net, `https://images-api.nasa.gov/search?${search}`, over)
    if (!answer.ok) return answer
    const items = listOf(field(field(answer.json, "collection"), "items"))
    return { ok: true, photos: items.flatMap((raw) => photoOf(raw) ?? []).filter((photo) => shaped(photo, ask)) }
  }
