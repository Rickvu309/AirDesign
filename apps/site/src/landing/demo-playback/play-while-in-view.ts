const visibleInViewThreshold = 0.35

export function playWhileInView(
  demo: Element,
  pauseButton: HTMLButtonElement | null,
  first: readonly Animation[],
): (next: readonly Animation[]) => void {
  let animations = first
  let inView = false
  let paused = false
  const playWhenWanted = () =>
    animations.forEach((animation) => (inView && !paused ? animation.play() : animation.pause()))

  new IntersectionObserver(
    ([entry]) => {
      if (entry === undefined) return
      inView = entry.isIntersecting
      playWhenWanted()
    },
    { threshold: visibleInViewThreshold },
  ).observe(demo)

  if (pauseButton) {
    pauseButton.hidden = false
    pauseButton.addEventListener("click", () => {
      paused = !paused
      pauseButton.setAttribute("aria-pressed", String(paused))
      playWhenWanted()
    })
  }

  return (next) => {
    const reachedMs = animations[0]?.currentTime ?? null
    next.forEach((animation) => (animation.currentTime = reachedMs))
    animations.forEach((animation) => animation.cancel())
    animations = next
    playWhenWanted()
  }
}
