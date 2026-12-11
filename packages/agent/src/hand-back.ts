import { AsyncLocalStorage } from "node:async_hooks"

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

let queue = Promise.resolve()

const answered = new AsyncLocalStorage<() => boolean>()

export class ScriptAnswered extends Error {}

export const untilAnswered = <T>(over: () => boolean, work: () => T): T => answered.run(over, work)

export async function handBack(): Promise<void> {
  const mine = queue.then(turn).then(turn)
  queue = mine
  await mine
  if (answered.getStore()?.() === true) throw new ScriptAnswered("The script was already answered.")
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
