const hidden = () => document.visibilityState === "hidden"

export function nextTask(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(undefined)
  })
}

async function hiddenTurn(): Promise<void> {
  await document.fonts.ready
  await nextTask()
}

export function paintFrames(): Promise<void> {
  if (hidden()) return hiddenTurn()
  return new Promise((resolve) => {
    let done = false
    const finish = () => {
      if (done) return
      done = true
      document.removeEventListener("visibilitychange", hide)
      resolve()
    }
    const hide = () => {
      if (hidden()) void hiddenTurn().then(finish)
    }
    document.addEventListener("visibilitychange", hide)
    requestAnimationFrame(() => requestAnimationFrame(finish))
  })
}

function changeIn(host: Element, ms: number): Promise<void> {
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect()
      clearTimeout(timer)
      document.fonts.removeEventListener("loadingdone", done)
      resolve()
    }
    const observer = new MutationObserver(done)
    const timer = setTimeout(done, ms)
    document.fonts.addEventListener("loadingdone", done)
    observer.observe(host, { subtree: true, childList: true, attributes: true, characterData: true })
  })
}

export async function settle(
  host: Element,
  ready: (host: Element) => boolean,
  frames: number,
  ms: number,
): Promise<void> {
  let waited = 0
  let until: number | undefined
  while (!ready(host)) {
    if (hidden()) {
      until ??= performance.now() + ms
      const left = until - performance.now()
      if (left <= 0) return
      await changeIn(host, left)
    } else {
      if (waited >= frames) return
      waited += 1
      await paintFrames()
    }
  }
}

export function whenIdle(within: number): Promise<void> {
  if (hidden() || typeof requestIdleCallback !== "function") return nextTask()
  return new Promise((resolve) => requestIdleCallback(() => resolve(), { timeout: within }))
}
