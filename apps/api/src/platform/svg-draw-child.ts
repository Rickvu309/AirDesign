import sharp from "sharp"

import type { SvgAsk, SvgDrawn } from "./svg-draw.js"

const memoryBytes = Number(process.argv[2]) * 1_048_576

setInterval(() => {
  if (process.memoryUsage.rss() > memoryBytes) process.kill(process.pid, "SIGKILL")
}, 25).unref()

const answer = (drawn: SvgDrawn) => process.send?.(drawn)

process.on("message", ({ id, ...asked }: SvgAsk & { readonly id: number }) => {
  sharp(asked.bytes, { density: asked.density })
    .resize(asked.width, asked.height, { fit: asked.fit })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
    .then(
      ({ data, info }) =>
        answer({
          id,
          rgba: new Uint8Array(data.buffer, data.byteOffset, data.length),
          width: info.width,
          height: info.height,
        }),
      () => answer({ id, failed: true }),
    )
})
