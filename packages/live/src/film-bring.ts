import { deckRoutes } from "@airdesign/catalog"
import { post } from "./doom-remote.js"

export async function bringFilmFiles(
  deck: string,
  from: string,
  sha256s: readonly string[],
): Promise<{ readonly files: ReadonlySet<string>; readonly refused: boolean }> {
  if (sha256s.length === 0) return { files: new Set(), refused: false }
  try {
    const brought = deckRoutes.filmBring.result(await post(deckRoutes.filmBring.path, { deck, from, sha256s }))
    if (brought.ok) return { files: new Set(brought.files), refused: false }
  } catch {
    return { files: new Set(), refused: true }
  }
  return { files: new Set(), refused: true }
}
