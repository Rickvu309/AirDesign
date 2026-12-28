import sharp from "sharp"

import type { PhotoAsk } from "./photo-asks.js"
import { photoWork } from "./photo-work.js"

sharp.cache(false)

const memoryBytes = Number(process.argv[2]) * 1_048_576

setInterval(() => {
  if (process.memoryUsage.rss() > memoryBytes) process.kill(process.pid, "SIGKILL")
}, 25).unref()

process.on("message", ({ id, photo }: { readonly id: number; readonly photo: PhotoAsk }) => {
  photoWork(photo).then(
    (answer) => process.send?.({ id, photo: answer }),
    () => process.send?.({ id, failed: true }),
  )
})

process.send?.({ ready: true })
