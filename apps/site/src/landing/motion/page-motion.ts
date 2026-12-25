import { clamp, follow, lerp } from "./curves"

const longestStep = 0.05
const scrollRate = 11

export const holdsStill = () => matchMedia("(prefers-reduced-motion: reduce)").matches

export function whileNear(element: Element, step: (seconds: number) => void): void {
  let frame = 0
  let last: number | undefined
  const tick = (now: number) => {
    const seconds = last === undefined ? 0 : Math.min(longestStep, (now - last) / 1000)
    last = now
    step(seconds)
    frame = requestAnimationFrame(tick)
  }
  new IntersectionObserver(
    ([entry]) => {
      cancelAnimationFrame(frame)
      last = undefined
      if (entry?.isIntersecting) frame = requestAnimationFrame(tick)
    },
    { rootMargin: "10% 0px" },
  ).observe(element)
}

export function loadPicturesAhead(section: HTMLElement): void {
  const watcher = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting) return
      section.querySelectorAll("img").forEach((picture) => (picture.loading = "eager"))
      watcher.disconnect()
    },
    { rootMargin: "150% 0px" },
  )
  watcher.observe(section)
}

export function scrolledThrough(section: HTMLElement): (seconds: number) => number {
  let shown: number | undefined
  return (seconds) => {
    const { top, height } = section.getBoundingClientRect()
    const reached = clamp(-top / Math.max(1, height - innerHeight))
    shown = shown === undefined ? reached : lerp(shown, reached, follow(scrollRate, seconds))
    return shown
  }
}

export function pauseSwitch(button: HTMLButtonElement): () => boolean {
  let paused = false
  button.hidden = false
  button.addEventListener("click", () => {
    paused = !paused
    button.setAttribute("aria-pressed", String(paused))
  })
  return () => paused
}

export function partsOf(root: ParentNode): <Part extends Element = HTMLElement>(selector: string) => Part {
  return <Part extends Element>(selector: string) => {
    const part = root.querySelector<Part>(selector)
    if (part === null) throw new Error(`the landing page has no ${selector}`)
    return part
  }
}
