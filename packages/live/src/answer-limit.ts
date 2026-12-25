import { bytesOf, limits } from "@airdesign/doom"

export const quickMilliseconds = 12_000

const heldMilliseconds = 85_000

const usualMillisecondsPerByte = 0.25

const slowestMillisecondsPerByte = 8

type Post = (path: string, body: unknown, signal: AbortSignal, heard: () => void) => Promise<unknown>

const usualWait = (bytes: number) => quickMilliseconds + bytes * usualMillisecondsPerByte

const longestWait = (bytes: number) => 3 * quickMilliseconds + bytes * slowestMillisecondsPerByte

const lowered = (growth: number) => Math.max(1, growth * 0.75)

export function answerLimit(post: Post, path: string, random: () => number) {
  let growth = { silent: 1, started: 1 }
  return async (body: object, signal?: AbortSignal): Promise<unknown> => {
    const held = "wait" in body && body.wait === true
    const grown = growth
    let phase = "silent" as keyof typeof growth
    let bytes = bytesOf(JSON.stringify(body))
    const cut = new AbortController()
    const after = (ms: number) => setTimeout(() => cut.abort(), ms)
    const wait = () => Math.min(usualWait(bytes) * grown[phase], longestWait(bytes))
    let timer = after(held ? heldMilliseconds : wait())
    const heard = () => {
      phase = "started"
      bytes = limits.body
      clearTimeout(timer)
      timer = after(wait())
    }
    try {
      const answer = await post(path, body, signal ? AbortSignal.any([signal, cut.signal]) : cut.signal, heard)
      if (!held) growth = { silent: lowered(growth.silent), started: lowered(growth.started) }
      return answer
    } catch (error) {
      if (!cut.signal.aborted || signal?.aborted === true) throw error
      const longer = Math.min(grown[phase] * (2 + random()), longestWait(bytes) / usualWait(bytes))
      growth = { ...growth, [phase]: Math.max(growth[phase], longer) }
      throw new TypeError(`AirDesign went quiet: ${path}`)
    } finally {
      clearTimeout(timer)
    }
  }
}
