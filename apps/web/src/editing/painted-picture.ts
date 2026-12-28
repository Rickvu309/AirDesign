import { fetchServed, installedFaces } from "@airdesign/render"
import { type ReactElement } from "react"
import { createRoot } from "react-dom/client"
import { nextTask, paintFrames, settle } from "./paint-frames"

export class PictureFontError extends Error {}

type PaintedPicture = {
  readonly image: HTMLImageElement
  readonly width: number
  readonly height: number
  readonly fonts: boolean
}

type SessionCache = {
  readonly images: Map<string, Promise<string>>
  readonly faceRules: Map<string, Promise<string>>
  rules: string | null
  faces: readonly Face[] | null
  installed: ReadonlySet<string> | null
}

function emptyCache(): SessionCache {
  return {
    images: new Map(),
    faceRules: new Map(),
    rules: null,
    faces: null,
    installed: null,
  }
}

function blobDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("painted-picture"))
    reader.readAsDataURL(blob)
  })
}

async function dataUrl(url: string): Promise<string> {
  try {
    const response = await fetchServed(url, { signal: AbortSignal.timeout(10_000) })
    if (!response.ok) throw new Error("Font file unavailable")
    return await blobDataUrl(await response.blob())
  } catch (cause) {
    throw new PictureFontError("Unable to embed slide font", { cause })
  }
}

async function shrunkUrl(url: string, longest: number): Promise<string> {
  const blob = await (await fetch(url)).blob()
  if (!blob.type.startsWith("image/") || blob.type === "image/svg+xml") return blobDataUrl(blob)
  const bitmap = await createImageBitmap(blob).catch(() => null)
  if (bitmap === null) return blobDataUrl(blob)
  const scale = longest / Math.max(bitmap.width, bitmap.height)
  if (scale >= 1) {
    bitmap.close()
    return blobDataUrl(blob)
  }
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(bitmap.width * scale)),
    Math.max(1, Math.round(bitmap.height * scale)),
  )
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close()
  return blobDataUrl(await canvas.convertToBlob({ type: "image/webp", quality: 0.9 }))
}

async function inlined(text: string, cache: Map<string, Promise<string>>, longest: number): Promise<string> {
  const found = [...text.matchAll(/blob:[^"')\s&]+/g)].map((match) => match[0])
  let next = text
  for (const url of new Set(found)) {
    const key = `${String(longest)}|${url}`
    let pending = cache.get(key)
    if (pending === undefined) {
      pending = shrunkUrl(url, longest).catch((error: unknown) => {
        cache.delete(key)
        throw error
      })
      cache.set(key, pending)
    }
    next = next.replaceAll(url, await pending)
  }
  return next
}

type Face = ReturnType<typeof installedFaces>[number]

type UsedFaces = { readonly families: ReadonlySet<string>; readonly looks: ReadonlySet<string> }

const faceSources = new Map<string, Promise<string>>()

function familyName(name: string): string {
  return name.trim().replace(/^["']|["']$/g, "")
}

function lookOf(family: string, weight: string, style: string): string {
  return `${family}|${weight}|${style}`
}

export function usedFaces(root: Element, installed: ReadonlySet<string>): UsedFaces {
  const families = new Set<string>()
  const looks = new Set<string>()
  const view = root.ownerDocument.defaultView
  if (view === null) return { families, looks }
  const walker = root.ownerDocument.createTreeWalker(root, view.NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    const parent = node.parentElement
    if (parent === null || (node.textContent ?? "").trim() === "") continue
    const style = view.getComputedStyle(parent)
    for (const name of style.fontFamily.split(",")) {
      const family = familyName(name)
      if (!installed.has(family)) continue
      families.add(family)
      looks.add(lookOf(family, style.fontWeight, style.fontStyle))
    }
  }
  return { families, looks }
}

function weightIn(face: string, weight: number): boolean {
  const [low = Number.NaN, high = low] = face.split(/\s+/).map(Number)
  return weight >= low && weight <= high
}

function faceCovers(face: Face, look: string): boolean {
  const [family, weight, style] = look.split("|")
  return familyName(face.family) === family && face.style === style && weightIn(face.weight, Number(weight))
}

export function neededFaces(faces: readonly Face[], used: UsedFaces): readonly Face[] {
  const unique = [
    ...new Map(
      faces.map((face) => [`${familyName(face.family)}|${face.style}|${face.weight}|${face.url}`, face]),
    ).values(),
  ]
  const needed = new Set<Face>()
  for (const look of used.looks) {
    const family = look.split("|")[0]
    const exact = unique.filter((face) => faceCovers(face, look))
    const kin = unique.filter((face) => familyName(face.family) === family)
    for (const face of exact.length > 0 ? exact : kin) needed.add(face)
  }
  return [...needed]
}

async function fontRules(root: Element, cache: SessionCache): Promise<string> {
  if (cache.faces === null || cache.installed === null) {
    cache.faces = installedFaces(document)
    cache.installed = new Set(cache.faces.map((face) => familyName(face.family)))
  }
  const used = usedFaces(root, cache.installed)
  const rules = await Promise.all(
    neededFaces(cache.faces, used).map((face) => {
      const key = `${familyName(face.family)}|${face.style}|${face.weight}|${face.url}`
      let cached = cache.faceRules.get(key)
      if (cached === undefined) {
        cached = (async () => {
          let pending = faceSources.get(face.url)
          if (pending === undefined) {
            pending = dataUrl(face.url).catch((error: unknown) => {
              faceSources.delete(face.url)
              throw error
            })
            faceSources.set(face.url, pending)
          }
          const source = await pending
          return `@font-face{font-family:${JSON.stringify(familyName(face.family))};font-style:${face.style};font-weight:${face.weight};src:url(${source})}`
        })().catch((error: unknown) => {
          cache.faceRules.delete(key)
          throw error
        })
        cache.faceRules.set(key, cached)
      }
      return cached
    }),
  )
  return rules.join("")
}

const editableWrap = "\n[data-text-body]{overflow-wrap:break-word;line-break:after-white-space}"

function pageRules(): string {
  const rules: string[] = []
  for (const sheet of document.styleSheets) {
    try {
      for (const rule of sheet.cssRules) if (!(rule instanceof CSSFontFaceRule)) rules.push(rule.cssText)
    } catch {
      continue
    }
  }
  return rules.join("\n")
}

async function svgOf(
  root: Element,
  width: number,
  height: number,
  background: boolean,
  cache: SessionCache,
): Promise<{ readonly svg: string; readonly fonts: boolean }> {
  const copy = root.cloneNode(true)
  if (copy instanceof HTMLElement && !background) copy.style.background = "transparent"
  const body = await inlined(new XMLSerializer().serializeToString(copy), cache.images, Math.max(width, height))
  const fontsCss = await fontRules(root, cache)
  cache.rules ??= pageRules()
  const style = `<style><![CDATA[${(fontsCss + cache.rules + editableWrap).replaceAll("]]>", "")}]]></style>`
  return {
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}"><div xmlns="http://www.w3.org/1999/xhtml" style="width:${width}px;height:${height}px">${style}${body}</div></foreignObject></svg>`,
    fonts: fontsCss.length > 0,
  }
}

async function drawn(svg: string): Promise<HTMLImageElement> {
  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  await image.decode()
  return image
}

const settledFrames = 120
const settledWithin = 4_000

type PictureSession = {
  readonly paint: (
    element: ReactElement,
    background: boolean,
    ready?: (host: Element) => boolean,
  ) => Promise<PaintedPicture>
  readonly close: () => void
}

export function pictureSession(width: number, height: number): PictureSession {
  const host = document.createElement("div")
  host.setAttribute("aria-hidden", "true")
  host.style.cssText = `position:fixed;left:${-width - 100}px;top:0;width:${width}px;height:${height}px;pointer-events:none`
  document.body.append(host)
  const root = createRoot(host)
  const cache = emptyCache()
  let closed = false
  return {
    async paint(element, background, ready = () => true) {
      root.render(element)
      await nextTask()
      if (host.firstElementChild === null) await paintFrames()
      await settle(host, ready, settledFrames, settledWithin)
      const images = [...host.querySelectorAll("img")]
      if (images.length > 0) await Promise.all(images.map((image) => image.decode().catch(() => undefined)))
      if (!ready(host)) throw new PictureFontError()
      const painted = host.firstElementChild
      if (painted === null) throw new Error("painted-picture")
      const { svg, fonts } = await svgOf(painted, width, height, background, cache)
      return { image: await drawn(svg), width, height, fonts }
    },
    close() {
      if (closed) return
      closed = true
      root.unmount()
      host.remove()
    },
  }
}

export async function paintedElement(
  element: ReactElement,
  width: number,
  height: number,
  background: boolean,
  ready: (host: Element) => boolean = () => true,
): Promise<PaintedPicture> {
  const session = pictureSession(width, height)
  try {
    return await session.paint(element, background, ready)
  } finally {
    session.close()
  }
}
