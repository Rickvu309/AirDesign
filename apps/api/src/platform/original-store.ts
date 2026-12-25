export type SignedOriginal = {
  readonly url: string
  readonly expires: string
}

export type OriginalUpload = SignedOriginal & { readonly headers: Readonly<Record<string, string>> }

export interface OriginalStore {
  read(key: string): Promise<Uint8Array | undefined>
  part(key: string, at: number, bytes: number): Promise<Uint8Array>
  write(key: string, bytes: Uint8Array): Promise<boolean>
  copy(from: string, to: string): Promise<boolean>
  upload(key: string, bytes: number): Promise<OriginalUpload>
  download(key: string, name?: string): Promise<SignedOriginal>
  size(key: string): Promise<number | undefined>
  delete(key: string): Promise<void>
  readonly misnamed?: (fault?: true) => void
}

export const originalLifetime = 15 * 60 * 1000
export const filmsFolder = "films/"

export function originalHeaders(bytes: number): Readonly<Record<string, string>> {
  return { "content-length": String(bytes), "if-none-match": "*" }
}

export const savedAsFile = { "content-type": "application/octet-stream", "content-disposition": "attachment" } as const

export function savedAs(name: string | undefined): Readonly<Record<keyof typeof savedAsFile, string>> {
  if (name === undefined) return savedAsFile
  const plain = name.replace(/[^\x20-\x7e]|["\\%]/gu, "_")
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (each) => `%${each.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return { ...savedAsFile, "content-disposition": `attachment; filename="${plain}"; filename*=UTF-8''${encoded}` }
}
