import sharp, { type Sharp } from "sharp"

import type { PhotoService, Served } from "../photo/photo-service.js"

export type PhotoSite = {
  readonly service: PhotoService
  readonly hold: () => void
  readonly release: () => void
  readonly refuse: (refusal: Extract<Served, { readonly ok: false }>["refusal"] | null) => void
  readonly shows: (texts: readonly string[]) => void
  readonly asked: () => number
}

const png = async (picture: Sharp): Promise<Served> => ({
  ok: true,
  bytes: new Uint8Array(await picture.png().toBuffer()),
})

export function photoSite(): PhotoSite {
  let gate = Promise.resolve()
  let open = () => {}
  let refused: Extract<Served, { readonly ok: false }>["refusal"] | null = null
  let asked = 0
  let lines: readonly object[] = []
  const answered = async (make: () => Promise<Served>): Promise<Served> => {
    asked += 1
    const refusal = refused
    await gate
    return refusal === null ? make() : { ok: false, refusal }
  }
  return {
    asked: () => asked,
    hold: () => {
      gate = new Promise((resolve) => {
        open = resolve
      })
    },
    release: () => open(),
    shows: (texts) => {
      lines = texts.map((text, at) => ({ text, sure: true, box: { x: 0, y: at * 40, w: 90, h: 40 - at } }))
    },
    refuse: (next) => {
      refused = next
    },
    service: {
      cutOut: (upright) =>
        answered(async () => {
          const { width, height } = await sharp(upright).metadata()
          const oval = `<svg width="${String(width)}" height="${String(height)}"><ellipse cx="50%" cy="50%" rx="30%" ry="38%"/></svg>`
          return png(
            sharp(upright)
              .ensureAlpha()
              .composite([{ input: Buffer.from(oval), blend: "dest-in" }]),
          )
        }),
      erase: (upright, mask) =>
        answered(async () => {
          const { width, height } = await sharp(upright).metadata()
          const where = await sharp(mask)
            .resize(width, height, { fit: "fill" })
            .removeAlpha()
            .extractChannel(0)
            .toBuffer()
          const filled = await sharp(upright).blur(60).joinChannel(where).png().toBuffer()
          return png(sharp(upright).composite([{ input: filled }]))
        }),
      place: () => answered(async () => ({ ok: false, refusal: "service" })),
      split: () => answered(async () => ({ ok: false, refusal: "service" })),
      words: async () => ({
        ok: true,
        bytes: Buffer.from(JSON.stringify({ width: 400, height: 40 * lines.length, words: lines })),
      }),
      recording: () => answered(async () => ({ ok: false, refusal: "service" })),
    },
  }
}
