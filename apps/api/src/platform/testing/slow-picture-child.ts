import type { PictureAsked } from "../svg-draw.js"

process.on("message", (asked: PictureAsked) => {
  setTimeout(() => process.send?.({ id: asked.id, rgba: new Uint8Array(4), width: 1, height: 1 }), 50)
})

process.send?.({ ready: true })
