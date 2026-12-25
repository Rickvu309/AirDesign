import { holdsStill, loadPicturesAhead, partsOf, scrolledThrough, whileNear } from "../motion/page-motion"
import { adCamera, adStepAt, adSteps, layoutFor, pageScale, wallDrift } from "./ad-wall"

const titleWidthInEms = 3.5

export function playAdScroll(section: HTMLElement): void {
  loadPicturesAhead(section)
  const part = partsOf(section)
  const pin = part("[data-pin]")
  const world = part("[data-world]")
  const drift = part("[data-drift]")
  const captions = [...section.querySelectorAll<HTMLElement>("[data-caption]")]
  const still = holdsStill()
  let step = still ? adSteps.length - 1 : 0

  const draw = () => {
    const view = { width: pin.clientWidth, height: pin.clientHeight }
    const halfPage = 270 * pageScale(view)
    pin.dataset.step = adSteps[step]
    pin.dataset.view = layoutFor(view)
    pin.toggleAttribute("data-cut", step >= adSteps.indexOf("cut"))
    pin.toggleAttribute("data-lit", step >= adSteps.indexOf("ad"))
    pin.toggleAttribute("data-sizes", step >= adSteps.indexOf("sizes"))
    pin.style.setProperty("--half-page", `${halfPage}px`)
    pin.style.setProperty("--aside", `${(view.width * 0.45 - halfPage) / titleWidthInEms}px`)
    world.style.transform = adCamera(view, step)
    captions.forEach((caption, index) => caption.toggleAttribute("data-on", index === step))
  }

  draw()
  new ResizeObserver(draw).observe(pin)
  if (still) return

  const scrolled = scrolledThrough(section)
  whileNear(section, (seconds) => {
    const progress = scrolled(seconds)
    const reached = adStepAt(progress)
    if (reached !== step) {
      step = reached
      draw()
    }
    const { x, y } = wallDrift(progress)
    drift.style.transform = `translate(${x}px, ${y}px)`
  })
}
