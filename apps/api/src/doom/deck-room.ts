import { limits } from "@airdesign/doom"

export const roomBytes = 6 * limits.deckBytes

type Waiting = { readonly bytes: number; readonly go: () => void }

let held = 0
const waiting: Waiting[] = []

function wake(): void {
  for (let next = waiting[0]; next !== undefined && held + next.bytes <= roomBytes; next = waiting[0]) {
    waiting.shift()
    held += next.bytes
    next.go()
  }
}

export async function withRoom<T>(bytes: number, work: () => Promise<T>): Promise<T> {
  const share = Math.min(Math.max(1, Math.ceil(bytes)), roomBytes)
  if (waiting.length === 0 && held + share <= roomBytes) held += share
  else await new Promise<void>((go) => waiting.push({ bytes: share, go }))
  try {
    return await work()
  } finally {
    held -= share
    wake()
  }
}
