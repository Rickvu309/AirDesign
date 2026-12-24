import { AsyncLocalStorage } from "node:async_hooks"

const turn = () => new Promise<void>((resolve) => setImmediate(resolve))

let queue = Promise.resolve()

export type Watch = { readonly over: () => boolean; readonly slowest: (part: string) => void }

const answered = new AsyncLocalStorage<Watch>()

class ScriptAnswered extends Error {}

export const untilAnswered = <T>(over: () => boolean, work: () => T, slowest: Watch["slowest"] = () => {}): T =>
  answered.run({ over, slowest }, work)

export const watching = (): Watch | undefined => answered.getStore()

export function unlessAnswered(): void {
  if (answered.getStore()?.over() === true) throw new ScriptAnswered("The script was already answered.")
}

export async function handBack(): Promise<void> {
  const mine = queue.then(turn).then(turn)
  queue = mine
  await mine
  unlessAnswered()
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
