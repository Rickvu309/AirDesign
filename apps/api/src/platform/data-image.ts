import { dataImage } from "@airdesign/catalog"

const escaped = /(%[0-9a-f]{2})/i

function percentDecoded(payload: string): Uint8Array {
  const pieces = payload
    .split(escaped)
    .map((piece, at) => (at % 2 === 1 ? Buffer.of(Number.parseInt(piece.slice(1), 16)) : Buffer.from(piece, "utf8")))
  return new Uint8Array(Buffer.concat(pieces))
}

export function dataImageBytes(text: string): Uint8Array | null {
  if (!dataImage(text)) return null
  const comma = text.indexOf(",")
  const payload = text.slice(comma + 1)
  const base64 = text.slice(0, comma).split(";").at(-1)!.toLowerCase() === "base64"
  return base64 ? new Uint8Array(Buffer.from(payload, "base64")) : percentDecoded(payload)
}
