import { mediaTypeOf } from "@airdesign/doom"

type Clipboard = Pick<DataTransfer, "files" | "getData">

const onlySvg = /^\s*(?:<meta[^>]*>\s*)?(<svg[\s>][\s\S]*<\/svg>)\s*$/i

export function pastedPicture(clipboard: Clipboard | null): Blob | undefined {
  if (clipboard === null) return undefined
  const file = clipboard.files[0]
  if (file !== undefined) return file
  const html = onlySvg.exec(clipboard.getData("text/html"))?.[1] ?? ""
  for (const markup of [clipboard.getData("image/svg+xml"), clipboard.getData("text/plain"), html]) {
    const bytes = new TextEncoder().encode(markup.trim())
    if (mediaTypeOf(bytes) === "image/svg+xml") return new Blob([bytes], { type: "image/svg+xml" })
  }
  return undefined
}
