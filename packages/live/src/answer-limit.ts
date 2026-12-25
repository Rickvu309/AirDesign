export const quickMilliseconds = 12_000

const patientMilliseconds = 60_000

const slowestBytesPerMillisecond = 16

const longestGrowth = 4

type Sent = { readonly path: string; readonly bytes: number; readonly wait: "quick" | "patient" }

export function answerLimits() {
  const growth = new Map<string, number>()
  return async <Answer>(
    { path, bytes, wait }: Sent,
    signal: AbortSignal | undefined,
    ask: (signal: AbortSignal, heard: () => void) => Promise<Answer>,
  ): Promise<Answer> => {
    const quick = wait === "quick"
    const grown = quick ? (growth.get(path) ?? 1) : 1
    const quiet = (quick ? quickMilliseconds : patientMilliseconds) * grown
    const cut = new AbortController()
    const after = (ms: number) => setTimeout(() => cut.abort(), ms)
    let timer = after(quiet + (bytes / slowestBytesPerMillisecond) * grown)
    const heard = () => {
      clearTimeout(timer)
      timer = after(quiet)
    }
    try {
      const answer = await ask(signal === undefined ? cut.signal : AbortSignal.any([signal, cut.signal]), heard)
      if (quick) growth.delete(path)
      return answer
    } catch (error) {
      if (!cut.signal.aborted || signal?.aborted === true) throw error
      if (quick) growth.set(path, Math.min(grown * 2, longestGrowth))
      throw new TypeError(`AirDesign went quiet: ${path}`)
    } finally {
      clearTimeout(timer)
    }
  }
}
