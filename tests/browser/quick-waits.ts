import { expect, type Page } from "@playwright/test"

export const servedRetryWaits = [2_000, 4_000, 8_000]

export async function quickWaits(page: Page, waits: readonly number[]): Promise<void> {
  await page.addInitScript((quick) => {
    const later = window.setTimeout.bind(window)
    Reflect.set(window, "setTimeout", (act: () => void, pause?: number, ...rest: unknown[]) =>
      later(act, pause !== undefined && quick.includes(pause) ? pause / 20 : pause, ...rest),
    )
  }, waits)
}

export async function endableWait(page: Page, wait: number): Promise<() => Promise<void>> {
  await page.addInitScript((length) => {
    const later = window.setTimeout.bind(window)
    const stop = window.clearTimeout.bind(window)
    const waiting = new Map<number, () => void>()
    Reflect.set(window, "setTimeout", (act: () => void, pause?: number, ...rest: unknown[]) => {
      const timer = later(act, pause, ...rest)
      if (pause === length) waiting.set(timer, act)
      return timer
    })
    Reflect.set(window, "clearTimeout", (timer?: number) => {
      if (timer !== undefined) waiting.delete(timer)
      stop(timer)
    })
    Reflect.set(window, "endWaits", () => {
      const ended = [...waiting]
      waiting.clear()
      for (const [timer, act] of ended) {
        stop(timer)
        act()
      }
      return ended.length
    })
  }, wait)
  return () =>
    expect.poll(() => page.evaluate(() => (Reflect.get(window, "endWaits") as () => number)())).toBeGreaterThan(0)
}
