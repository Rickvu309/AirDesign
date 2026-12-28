export function newestFirst(atOnce: number) {
  const queue: (() => void)[] = []
  let working = 0
  let place = 0
  const turn = () =>
    new Promise<void>((go) => {
      if (place === 0) queueMicrotask(() => (place = 0))
      queue.splice(place, 0, go)
      place += 1
    })
  return async <Made>(work: () => Promise<Made>): Promise<Made> => {
    if (working === atOnce) await turn()
    else working += 1
    try {
      return await work()
    } finally {
      const next = queue.shift()
      place = Math.max(0, place - 1)
      if (next === undefined) working -= 1
      else next()
    }
  }
}
