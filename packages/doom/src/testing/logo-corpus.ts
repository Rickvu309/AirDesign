import { limits } from "../model/limits.js"
import type { InkBox } from "../media/ink-box.js"
import type { MediaType, PixelSize } from "../media/media-bytes.js"
import { utf8Bytes, utf8Text } from "../model/utf8.js"

type Fs = { readFileSync(path: string): Uint8Array }

export type LogoFile = {
  readonly name: string
  readonly bytes: Uint8Array
  readonly hostile: boolean
  readonly type?: MediaType
  readonly size?: PixelSize
  readonly ink?: InkBox
}

type Listed = Omit<LogoFile, "bytes">

const folder = () =>
  `${(globalThis as { readonly process?: { cwd(): string } }).process?.cwd() ?? "."}/tests/fixtures/logos/`

const listed: readonly Listed[] = [
  {
    name: "svg-single-path-art.svg",
    hostile: false,
    type: "image/svg+xml",
    size: { width: 100, height: 100 },
    ink: { x: 30, y: 30, w: 40, h: 40 },
  },
  { name: "svg-multi-colour-art.svg", hostile: false, type: "image/svg+xml", size: { width: 120, height: 40 } },
  { name: "svg-gradient-art.svg", hostile: false, type: "image/svg+xml", size: { width: 80, height: 80 } },
  { name: "svg-viewbox-only-art.svg", hostile: false, type: "image/svg+xml", size: { width: 200, height: 50 } },
  { name: "svg-pt-units-art.svg", hostile: false, type: "image/svg+xml", size: { width: 100, height: 40 } },
  { name: "hostile-script-art.svg", hostile: true },
  { name: "hostile-onload-art.svg", hostile: true },
  { name: "hostile-foreign-object-art.svg", hostile: true },
  { name: "hostile-external-href-art.svg", hostile: true },
  { name: "hostile-entity-art.svg", hostile: true },
  { name: "webp-vp8.webp", hostile: false, type: "image/webp", size: { width: 40, height: 20 } },
  { name: "webp-vp8l.webp", hostile: false, type: "image/webp", size: { width: 30, height: 30 } },
  {
    name: "webp-vp8x-alpha.webp",
    hostile: false,
    type: "image/webp",
    size: { width: 100, height: 50 },
    ink: { x: 20, y: 10, w: 60, h: 30 },
  },
  {
    name: "png-margin-40.png",
    hostile: false,
    type: "image/png",
    size: { width: 100, height: 100 },
    ink: { x: 20, y: 20, w: 60, h: 60 },
  },
  { name: "png-wordmark-6x1.png", hostile: false, type: "image/png", size: { width: 120, height: 20 } },
  { name: "png-mark-1x1.png", hostile: false, type: "image/png", size: { width: 48, height: 48 } },
  { name: "png-dark-transparent.png", hostile: false, type: "image/png", size: { width: 64, height: 32 } },
  { name: "jpeg-white-box.jpg", hostile: false, type: "image/jpeg", size: { width: 64, height: 64 } },
]

const open = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 40 40">'

const made: readonly LogoFile[] = [
  {
    name: "hostile-oversize.svg",
    hostile: true,
    bytes: utf8Bytes(`${open}<path d="M0 0${" h1".repeat(Math.ceil(limits.svgBytes / 3))}"/></svg>`),
  },
  {
    name: "hostile-stress.svg",
    hostile: true,
    bytes: utf8Bytes(`${open}${'<rect width="1" height="1"/>'.repeat(20_000)}</svg>`),
  },
]

export async function logoCorpus(): Promise<readonly LogoFile[]> {
  const fsName = "node:fs"
  const fs = (await import(fsName)) as Fs
  const read = listed.map((file) => ({ ...file, bytes: new Uint8Array(fs.readFileSync(folder() + file.name)) }))
  return [...read, ...made]
}

const active: readonly (readonly [string, RegExp])[] = [
  ["script", /<script\b/i],
  ["foreignObject", /<foreignObject\b/i],
  ["iframe", /<iframe\b/i],
  ["object", /<object\b/i],
  ["embed", /<embed\b/i],
  ["animation", /<(animate\w*|set)\b/i],
  ["event handler", /\son\w+\s*=/i],
  ["script address", /javascript:|vbscript:/i],
  ["outside reference", /\shref\s*=\s*"(?!#|data:image\/(png|jpeg|gif|webp);base64,)/i],
  ["outside paint", /url\(\s*(?!(['"]|&quot;)?#)/i],
  ["document type", /<!DOCTYPE|<!ENTITY/i],
  ["import", /@import/i],
]

export function activeParts(stored: Uint8Array): readonly string[] {
  const text = utf8Text(stored) ?? ""
  return active.flatMap(([name, found]) => (found.test(text) ? [name] : []))
}
