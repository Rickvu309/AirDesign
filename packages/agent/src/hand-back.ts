const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

let queue = Promise.resolve()

export function handBack(): Promise<void> {
  const mine = queue.then(turn).then(turn)
  queue = mine
  return mine
}

export function turns(every: number) {
  let spent = 0
  return {
    spend(layers: number): void {
      spent += layers
    },
    async give(): Promise<void> {
      if (spent < every) return
      spent = 0
      await handBack()
    },
  }
}

export type Turns = ReturnType<typeof turns>
