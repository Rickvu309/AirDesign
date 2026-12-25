import { deckRoutes, type WireRefusal } from "@airdesign/catalog"
import { type FilmFault, type FilmFile, readFilmFile } from "@airdesign/doom"
import { post } from "./doom-remote.js"
import { hex } from "./part.js"

type PlacedFilmFile =
  | { readonly ok: true; readonly sha256: string; readonly file: FilmFile }
  | { readonly ok: false; readonly refusal: WireRefusal | FilmFault | "offline" }

const failed = (refusal: WireRefusal | FilmFault | "offline") => ({ ok: false as const, refusal })

function put(
  url: string,
  headers: Readonly<Record<string, string>>,
  file: Blob,
  signal: AbortSignal,
  sent: (share: number) => void,
): Promise<boolean> {
  return new Promise((done) => {
    const request = new XMLHttpRequest()
    const settle = (ok: boolean) => {
      signal.removeEventListener("abort", stop)
      done(ok)
    }
    const stop = () => request.abort()
    request.upload.onprogress = (event) => sent(event.loaded / file.size)
    request.onload = () => settle((request.status >= 200 && request.status < 300) || request.status === 412)
    request.onerror = request.onabort = () => settle(false)
    request.open("PUT", url)
    for (const [name, value] of Object.entries(headers))
      if (name.toLowerCase() !== "content-length") request.setRequestHeader(name, value)
    signal.addEventListener("abort", stop)
    if (signal.aborted) settle(false)
    else request.send(file)
  })
}

export async function placeFilmFile(
  deck: string,
  file: Blob,
  signal: AbortSignal,
  sent: (share: number) => void = () => {},
): Promise<PlacedFilmFile> {
  try {
    const read = await readFilmFile(
      file.size,
      async (at, bytes) => new Uint8Array(await file.slice(at, at + bytes).arrayBuffer()),
    )
    if (typeof read === "string") return failed(read)
    const sha256 = hex(await crypto.subtle.digest("SHA-256", await file.arrayBuffer()))
    const asked = deckRoutes.filmUpload.result(
      await post(deckRoutes.filmUpload.path, { deck, bytes: file.size, sha256 }, signal),
    )
    if (!asked.ok) return asked
    if ("file" in asked) return { ok: true, sha256, file: asked.file }
    if (!(await put(asked.url, asked.headers, file, signal, sent))) return failed("offline")
    const kept = deckRoutes.filmKeep.result(await post(deckRoutes.filmKeep.path, { deck, sha256 }, signal))
    return kept.ok ? { ok: true, sha256, file: kept.file } : kept
  } catch {
    return failed("offline")
  }
}
