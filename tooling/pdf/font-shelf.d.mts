export const shelvedFamilies: readonly string[]
export const paintedFamilies: readonly string[]
export const shelfFolder: string
export const offShelf: typeof fetch

export function fontShelf(folder: string): {
  read(key: string): Promise<Buffer | undefined>
  write(key: string, bytes: Uint8Array): Promise<void>
}
export function shelveFonts(
  fonts: { family(name: string): Promise<{ ok: true } | { ok: false; refusal: string }> },
  families?: readonly string[],
  sleep?: (milliseconds: number) => Promise<unknown>,
): Promise<void>
