import { type Letters, lettersIn, styleOf } from "../letters/letters.js"

declare const process: {
  getBuiltinModule: (name: "node:fs") => { readFileSync: (file: URL) => Uint8Array }
}

export async function geist(): Promise<Letters> {
  const file = new URL("../../../../apps/api/fonts/Geist[wght].ttf", import.meta.url)
  const bytes = process.getBuiltinModule("node:fs").readFileSync(file)
  return lettersIn(new Uint8Array(bytes).buffer, styleOf(undefined))
}
