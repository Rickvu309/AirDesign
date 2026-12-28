import { fetchBytes, fetchImage, type FetchedImage } from "./image-fetch.js"
import { imageAddress } from "./web-address.js"
import { pinnedNet, type PinnedNet } from "./pinned-net.js"

export const pageNet = pinnedNet(
  "text/html, application/manifest+json, application/json;q=0.9, */*;q=0.1",
  "Mozilla/5.0 (compatible; AirDesign-logo-fetch/1)",
)

const leastIconSide = 64
export const iconCap = 512 * 1024

const pageCap = 600_000
const manifestCap = 100_000
const iconTries = 3
const tagCap = 4_096

type SiteIcon = {
  readonly href: string
  readonly size: number
  readonly vector: boolean
  readonly touch: boolean
}

export type FoundIcon = Extract<FetchedImage, { readonly ok: true }>

export type SiteIcons =
  | { readonly ok: true; readonly icon: FoundIcon }
  | { readonly ok: false; readonly miss: "none" | "small"; readonly cut?: true }

const unread: ReadonlySet<string> = new Set(["busy", "stopped", "timeout"])

export const shortOf = (refusal: string) => unread.has(refusal)

const attributes = {
  rel: /\srel\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
  href: /\shref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
  type: /\stype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
  sizes: /\ssizes\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i,
} as const

const attribute = (tag: string, name: keyof typeof attributes) =>
  attributes[name]
    .exec(tag)
    ?.slice(1)
    .find((value) => value !== undefined)

const decoded = (text: string) =>
  text
    .replaceAll("&amp;", "&")
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")

function largest(sizes: string | undefined): number {
  if (sizes === undefined) return 0
  if (/\bany\b/i.test(sizes)) return Number.POSITIVE_INFINITY
  return Math.max(
    0,
    ...[...sizes.matchAll(/(?<!\d)(\d+)\s*x\s*(\d+)/gi)].map((pair) => Math.min(Number(pair[1]), Number(pair[2]))),
  )
}

const isVector = (href: string, type: string | undefined) => type === "image/svg+xml" || /\.svg(?:$|[?#])/i.test(href)

function absolute(href: string, base: URL): string | undefined {
  if (!URL.canParse(decoded(href), base.href)) return undefined
  const url = new URL(decoded(href), base.href)
  return url.protocol === "https:" ? url.href : undefined
}

function* linkTags(html: string): Generator<string> {
  const start = /<link\b/gi
  for (let found = start.exec(html); found !== null; found = start.exec(html)) {
    const end = html.indexOf(">", found.index)
    if (end === -1) return
    if (end - found.index <= tagCap) yield html.slice(found.index, end + 1)
    start.lastIndex = end + 1
  }
}

export function pageIcons(html: string, base: URL): { readonly icons: SiteIcon[]; readonly manifest?: string } {
  const icons: SiteIcon[] = []
  let manifest: string | undefined
  for (const tag of linkTags(html)) {
    const rel = attribute(tag, "rel")?.toLowerCase().split(/\s+/) ?? []
    const raw = attribute(tag, "href")
    const href = raw === undefined ? undefined : absolute(raw, base)
    if (href === undefined) continue
    if (rel.includes("manifest")) manifest ??= href
    const touch = rel.includes("apple-touch-icon") || rel.includes("apple-touch-icon-precomposed")
    if (!touch && !rel.includes("icon")) continue
    const vector = isVector(href, attribute(tag, "type")?.toLowerCase())
    icons.push({ href, vector, touch, size: largest(attribute(tag, "sizes")) || (touch ? 180 : 0) })
  }
  return manifest === undefined ? { icons } : { icons, manifest }
}

export function manifestIcons(text: string, base: URL): SiteIcon[] {
  let parsed: unknown
  try {
    parsed = JSON.parse(text)
  } catch {
    return []
  }
  const listed = typeof parsed === "object" && parsed !== null && "icons" in parsed ? parsed.icons : undefined
  if (!Array.isArray(listed)) return []
  return listed.flatMap((icon: unknown) => {
    if (typeof icon !== "object" || icon === null || !("src" in icon) || typeof icon.src !== "string") return []
    const href = absolute(icon.src, base)
    if (href === undefined) return []
    const type = "type" in icon && typeof icon.type === "string" ? icon.type : undefined
    const sizes = "sizes" in icon && typeof icon.sizes === "string" ? icon.sizes : undefined
    return [{ href, vector: isVector(href, type), touch: false, size: largest(sizes) }]
  })
}

export function iconOrder(icons: readonly SiteIcon[]): SiteIcon[] {
  const seen = new Set<string>()
  return [...icons]
    .filter((icon) => (seen.has(icon.href) ? false : (seen.add(icon.href), true)))
    .filter((icon) => icon.vector || icon.size === 0 || icon.size >= leastIconSide)
    .sort((a, b) => Number(b.vector) - Number(a.vector) || b.size - a.size)
}

export const sharpEnough = (icon: FoundIcon) =>
  icon.type === "image/svg+xml" || Math.max(icon.width, icon.height) >= leastIconSide

export async function siteIcons(
  domain: string,
  net: { readonly page: PinnedNet; readonly image: PinnedNet },
  deadline: number,
  lane: string,
): Promise<SiteIcons> {
  const left = () => Math.max(1, deadline - Date.now())
  const home = imageAddress(`https://${domain}/`)
  const page =
    home === null ? undefined : await fetchBytes(home, net.page, { wait: left(), cap: pageCap, partial: true })
  if (page === undefined) return { ok: false, miss: "none" }
  if (!page.ok) return { ok: false, miss: "none", ...(shortOf(page.refusal) ? { cut: true } : {}) }
  const html = new TextDecoder().decode(page.bytes)
  const found = pageIcons(html, page.url)
  const manifest = found.manifest === undefined ? null : imageAddress(found.manifest)
  const fromManifest =
    manifest === null
      ? []
      : await fetchBytes(manifest, net.page, { wait: Math.min(left(), 800), cap: manifestCap }).then((answer) =>
          answer.ok ? manifestIcons(new TextDecoder().decode(answer.bytes), answer.url) : [],
        )
  const listed = [...found.icons, ...fromManifest]
  const ordered = iconOrder(listed)
  let small = ordered.length < new Set(listed.map((icon) => icon.href)).size
  const conventional = new URL("/apple-touch-icon.png", page.url).href
  const tries = [...ordered.slice(0, iconTries).map((icon) => icon.href), conventional]
  let cut = false
  for (const href of new Set(tries)) {
    if (left() <= 1) {
      cut = true
      break
    }
    const address = imageAddress(href)
    const fetched =
      address === null ? undefined : await fetchImage(address, net.image, { wait: left(), cap: iconCap, lane })
    if (fetched === undefined) continue
    if (!fetched.ok) {
      cut ||= shortOf(fetched.refusal)
      continue
    }
    if (sharpEnough(fetched)) return { ok: true, icon: fetched }
    small = true
  }
  return { ok: false, miss: small ? "small" : "none", ...(cut ? { cut: true } : {}) }
}
