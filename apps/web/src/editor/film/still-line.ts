import type { OpenFilm } from "@airdesign/film"

type Drawer = Pick<OpenFilm, "draw">
type Still = { readonly draw: () => Promise<void>; readonly urgent: boolean }

const lines = new WeakMap<Drawer, { waiting: Still[]; busy: boolean }>()

function lineOf(player: Drawer) {
  const line = lines.get(player) ?? { waiting: [], busy: false }
  lines.set(player, line)
  return line
}

async function work(line: ReturnType<typeof lineOf>) {
  if (line.busy) return
  line.busy = true
  while (line.waiting.length > 0) {
    const urgent = line.waiting.findIndex((still) => still.urgent)
    const [next] = line.waiting.splice(Math.max(0, urgent), 1)
    await next?.draw()
  }
  line.busy = false
}

export function askStill(player: Drawer, ask: Parameters<Drawer["draw"]>, urgent = false) {
  const line = lineOf(player)
  let still: Still
  const image = new Promise<ImageBitmap | null>((resolve, reject) => {
    still = { urgent, draw: () => player.draw(...ask).then(resolve, reject) }
    line.waiting.push(still)
  })
  void work(line)
  return {
    image,
    leave: () => {
      line.waiting = line.waiting.filter((each) => each !== still)
    },
  }
}
