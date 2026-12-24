import { fontRoutes } from "@airdesign/fonts"

const family = "Instrument Serif"
export const serifWait = 900

type Face = { readonly url: string; readonly style: string; readonly weight: string }

const isFace = (face: unknown): face is Face =>
  typeof face === "object" &&
  face !== null &&
  "url" in face &&
  typeof face.url === "string" &&
  face.url.startsWith(`${fontRoutes.file.path}?`) &&
  "style" in face &&
  typeof face.style === "string" &&
  "weight" in face &&
  typeof face.weight === "string"

async function install(): Promise<void> {
  const answer = await fetch(`${fontRoutes.family.path}?family=${encodeURIComponent(family)}`)
  if (!answer.ok) return
  const manifest = (await answer.json()) as { readonly faces?: readonly unknown[] }
  const faces = (manifest.faces ?? []).filter(isFace)
  const loaded = await Promise.all(
    faces.map(({ url, style, weight }) => new FontFace("Daydream Serif", `url("${url}")`, { style, weight }).load()),
  )
  for (const face of loaded) document.fonts.add(face)
}

let installing: Promise<void> | undefined

export const loadSerif = (): Promise<void> => (installing ??= install().catch(() => undefined))
