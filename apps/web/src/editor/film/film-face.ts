import { exactUrl, fallbackFont, fontRoutes } from "@airdesign/fonts"

type Face = { readonly url: string; readonly style: string }

const isFace = (face: unknown): face is Face =>
  typeof face === "object" &&
  face !== null &&
  "url" in face &&
  typeof face.url === "string" &&
  isServed(face.url) &&
  "style" in face &&
  typeof face.style === "string"

const isServed = (url: string) => url.startsWith(`${fontRoutes.file.path}?`)
const servedUrl = (url: string | undefined) => (url !== undefined && isServed(url) ? url : undefined)

async function uprightOf(family: string): Promise<string | undefined> {
  const answer = await fetch(`${fontRoutes.family.path}?family=${encodeURIComponent(family)}`)
  if (answer.status === 404) return undefined
  if (!answer.ok) throw new Error(`a typeface did not load: ${answer.status}`)
  const { faces = [] } = (await answer.json()) as { readonly faces?: readonly unknown[] }
  return faces.filter(isFace).find(({ style }) => style === "normal")?.url
}

export async function faceOf(family: string): Promise<Blob> {
  const url = servedUrl(exactUrl(family)) ?? (await uprightOf(family)) ?? (await uprightOf(fallbackFont))
  if (url === undefined) throw new Error(`no typeface ${family}`)
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`a typeface did not load: ${answer.status}`)
  return answer.blob()
}
