export type Rest = () => Promise<void>

const longest = 8

const turn = () =>
  new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => {
      port1.close()
      resolve()
    }
    port2.postMessage(null)
  })

export function restOf(signal?: AbortSignal, time: Pick<Performance, "now"> = performance): Rest {
  let woke = time.now()
  return async () => {
    signal?.throwIfAborted()
    if (time.now() - woke < longest) return
    await turn()
    signal?.throwIfAborted()
    woke = time.now()
  }
}
