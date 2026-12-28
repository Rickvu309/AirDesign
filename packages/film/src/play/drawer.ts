import { faceMark, iconMark, type FromDrawer, type ToDrawer } from "../work/messages.js"
import type { Media } from "../photo/sources.js"
import { plainPicture } from "./plain-picture.js"

const mostRestarts = 3

type Pieces = Extract<ToDrawer, { kind: "pieces" }>
export type Order = Exclude<ToDrawer, Pieces> | Omit<Pieces, "heard">

export type Icon = (name: string, tint: string) => Promise<Blob>

export const namedIcon =
  (icon: Icon): Media =>
  async (id) => {
    const cut = id.lastIndexOf(" ")
    return icon(id.slice(0, cut), id.slice(cut + 1))
  }

export type Drawer = {
  readonly ask: (message: Order) => void
  readonly close: () => void
}

export function drawerOf(
  { media, face, icon }: { readonly media: Media; readonly face: Media; readonly icon: Media },
  hear: (message: Exclude<FromDrawer, { kind: "media" | "lost" }>) => void,
  again: () => void,
  over: (reason: string) => void,
): Drawer {
  let restarts = 0
  let heard = 0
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
          heard += 1
          hear(data)
          return
        case "failed":
          if (data.key !== null) heard += 1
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
    heard = 0
    again()
  }

  return {
    ask(message) {
      worker.postMessage((message.kind === "pieces" ? { ...message, heard } : message) satisfies ToDrawer)
    },
    close() {
      worker.terminate()
    },
  }
}
