import type { FromDrawer, ToDrawer } from "../work/messages.js"
import type { Media } from "../photo/solid.js"

const mostRestarts = 3

export type Drawer = {
  readonly ask: (message: ToDrawer) => void
  readonly close: () => void
}

export function drawerOf(
  { media, face }: { readonly media: Media; readonly face: ArrayBuffer | null },
  hear: (message: Exclude<FromDrawer, { kind: "media" | "lost" }>) => void,
  again: () => void,
): Drawer {
  let restarts = 0
  let worker = start()

  async function send(id: string, to: Worker) {
    let blob: Blob | null = null
    try {
      blob = await media(id)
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
          restart()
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
      if (made === worker) hear({ kind: "failed", key: null, reason: message })
    })
    made.postMessage({ kind: "open", face } satisfies ToDrawer)
    return made
  }

  function restart() {
    worker.terminate()
    if (++restarts > mostRestarts) {
      hear({ kind: "failed", key: null, reason: "the graphics card stopped" })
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
