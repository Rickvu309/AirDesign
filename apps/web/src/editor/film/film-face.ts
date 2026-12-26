import { fallbackFont, fontRoutes } from "@airdesign/fonts"

type Face = { readonly url: string; readonly style: string }

const isFace = (face: unknown): face is Face =>
  typeof face === "object" &&
  face !== null &&
  "url" in face &&
  typeof face.url === "string" &&
  face.url.startsWith(`${fontRoutes.file.path}?`) &&
  "style" in face &&
  typeof face.style === "string"

async function uprightOf(family: string): Promise<string | undefined> {
  const answer = await fetch(`${fontRoutes.family.path}?family=${encodeURIComponent(family)}`)
  if (answer.status === 404) return undefined
  if (!answer.ok) throw new Error(`a typeface did not load: ${answer.status}`)
  const { faces = [] } = (await answer.json()) as { readonly faces?: readonly unknown[] }
  return faces.filter(isFace).find(({ style }) => style === "normal")?.url
}

export async function faceOf(family: string): Promise<Blob> {
  const url = (await uprightOf(family)) ?? (await uprightOf(fallbackFont))
  if (url === undefined) throw new Error(`no typeface ${family}`)
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`a typeface did not load: ${answer.status}`)
  return answer.blob()
}
