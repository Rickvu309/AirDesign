import { placeFilmFile } from "@airdesign/live"
import { filmCopy } from "@/copy/film-copy"

const words = filmCopy.photos.recordingRefused
const posterMs = 3_000
const posterWide = 1_600

export function posterOf(file: Blob, signal: AbortSignal): Promise<Blob | null> {
  const video = document.createElement("video")
  const url = URL.createObjectURL(file)
  const late = AbortSignal.any([signal, AbortSignal.timeout(posterMs)])
  return new Promise<Blob | null>((done) => {
    const draw = () => {
      if (video.videoWidth === 0) return done(null)
      const canvas = document.createElement("canvas")
      canvas.width = Math.min(posterWide, video.videoWidth)
      canvas.height = Math.round((canvas.width * video.videoHeight) / video.videoWidth)
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height)
      canvas.toBlob(done, "image/webp", 0.8)
    }
    late.addEventListener("abort", () => done(null), { once: true })
    video.onerror = () => done(null)
    video.onloadeddata = draw
    video.muted = true
    video.preload = "auto"
    video.src = url
  }).finally(() => {
    video.removeAttribute("src")
    URL.revokeObjectURL(url)
  })
}

export async function recordingFor(
  deck: string,
  file: File,
  signal: AbortSignal,
): Promise<{ readonly told: string } | { readonly refusal: string }> {
  const placed = await placeFilmFile(deck, file, signal)
  if (!placed.ok) {
    const refusal = placed.refusal === "pixels" ? "size" : placed.refusal
    return { refusal: Object.hasOwn(words, refusal) ? words[refusal as keyof typeof words] : words.unsent }
  }
  if (placed.file.kind !== "video") return { refusal: words.type }
  const { seconds } = placed.file
  return {
    told: `This is a screen recording of ${String(Math.round(seconds))} seconds. It is already in the film's files. Read it with recording({ sha256: "${placed.sha256}", bytes: ${String(file.size)} }).`,
  }
}
