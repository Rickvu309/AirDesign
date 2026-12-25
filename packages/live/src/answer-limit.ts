import { bytesOf, limits } from "@airdesign/doom"

export const quickMilliseconds = 12_000

const heldMilliseconds = 85_000

const slowestBytesPerMillisecond = 16

type Post = (path: string, body: unknown, signal: AbortSignal, heard: () => void) => Promise<unknown>

export function answerLimit(post: Post, path: string) {
  let growth = 1
  return async (body: object, signal?: AbortSignal): Promise<unknown> => {
    const held = "wait" in body && body.wait === true
    const grown = held ? 1 : growth
    const cut = new AbortController()
    const after = (quiet: number, bytes: number) =>
      setTimeout(() => cut.abort(), (quiet + bytes / slowestBytesPerMillisecond) * grown)
    let timer = after(held ? heldMilliseconds : quickMilliseconds, bytesOf(JSON.stringify(body)))
    const heard = () => {
      clearTimeout(timer)
      timer = after(quickMilliseconds, limits.body)
    }
    try {
      const answer = await post(path, body, signal ? AbortSignal.any([signal, cut.signal]) : cut.signal, heard)
      if (!held) growth = 1
      return answer
    } catch (error) {
      if (!cut.signal.aborted || signal?.aborted === true) throw error
      if (!held) growth = Math.max(growth, grown * 2)
      throw new TypeError(`AirDesign went quiet: ${path}`)
    } finally {
      clearTimeout(timer)
    }
  }
}
