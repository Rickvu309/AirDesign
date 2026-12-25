import { bytesOf, limits } from "@airdesign/doom"

export const quickMilliseconds = 12_000

const heldMilliseconds = 85_000

const usualMillisecondsPerByte = 0.25

const slowestMillisecondsPerByte = 8

type Post = (path: string, body: unknown, signal: AbortSignal, heard: () => void) => Promise<unknown>

const waitOf = (bytes: number, growth: number) =>
  Math.min(
    (quickMilliseconds + bytes * usualMillisecondsPerByte) * growth,
    3 * quickMilliseconds + bytes * slowestMillisecondsPerByte,
  )

export function answerLimit(post: Post, path: string) {
  let growth = { silent: 1, started: 1 }
  return async (body: object, signal?: AbortSignal): Promise<unknown> => {
    const held = "wait" in body && body.wait === true
    const grown = growth
    let phase = "silent" as keyof typeof growth
    const cut = new AbortController()
    const after = (ms: number) => setTimeout(() => cut.abort(), ms)
    let timer = after(held ? heldMilliseconds : waitOf(bytesOf(JSON.stringify(body)), grown.silent))
    const heard = () => {
      phase = "started"
      clearTimeout(timer)
      timer = after(waitOf(limits.body, grown.started))
    }
    try {
      const answer = await post(path, body, signal ? AbortSignal.any([signal, cut.signal]) : cut.signal, heard)
      if (!held) growth = { silent: 1, started: 1 }
      return answer
    } catch (error) {
      if (!cut.signal.aborted || signal?.aborted === true) throw error
      if (!held || phase === "started") growth = { ...growth, [phase]: Math.max(growth[phase], grown[phase] * 2) }
      throw new TypeError(`AirDesign went quiet: ${path}`)
    } finally {
      clearTimeout(timer)
    }
  }
}
