export function late(ms: number): {
  readonly over: Promise<"waiting">
  readonly left: () => boolean
  readonly stop: () => void
} {
  let timer: NodeJS.Timeout | undefined
  let left = false
  const over = new Promise<"waiting">((resolve) => {
    timer = setTimeout(
      () => {
        left = true
        resolve("waiting")
      },
      Math.max(0, ms),
    )
    timer.unref()
  })
  return { over, left: () => left, stop: () => clearTimeout(timer) }
}
