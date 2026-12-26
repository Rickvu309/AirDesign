import { faceMark, iconMark, type FromDrawer, type ToDrawer } from "../work/messages.js"
import type { Media } from "../photo/sources.js"
import { plainPicture } from "./plain-picture.js"

const mostRestarts = 3

export type Drawer = {
  readonly ask: (message: ToDrawer) => void
  readonly close: () => void
}

export function drawerOf(
  { media, face, icon }: { readonly media: Media; readonly face: Media; readonly icon: Media },
  hear: (message: Exclude<FromDrawer, { kind: "media" | "lost" }>) => void,
  again: () => void,
  over: (reason: string) => void,
): Drawer {
  let restarts = 0
  let worker = start()

  async function send(id: string, to: Worker) {
    let blob: Blob | null = null
    try {
      if (id.startsWith(faceMark)) blob = await face(id.slice(faceMark.length))
      else if (id.startsWith(iconMark)) blob = await plainPicture(await icon(id.slice(iconMark.length)))
      else blob = await plainPicture(await media(id))
    } finally {
      to.postMessage({ kind: "media", id, blob } satisfies ToDrawer)
    }
  }

  function start(): Worker {
    const made = new Worker(new URL("../work/draw.worker.js", import.meta.url), { type: "module" })
    made.addEventListener("message", ({ data }: MessageEvent<FromDrawer>) => {
      if (made !== worker) return
      switch (data.kind) {
        case "media":
          void send(data.id, made).catch(() => undefined)
          return
        case "lost":
          restart("the graphics card stopped")
          return
        case "ready":
          restarts = 0
          hear(data)
          return
        default:
          hear(data)
      }
    })
    made.addEventListener("error", ({ message }) => {
      if (made === worker) restart(message)
    })
    return made
  }

  function restart(reason: string) {
    worker.terminate()
    if (++restarts > mostRestarts) {
      over(reason)
      return
    }
    worker = start()
    again()
  }

  return {
    ask(message) {
      worker.postMessage(message)
    },
    close() {
      worker.terminate()
    },
  }
}
