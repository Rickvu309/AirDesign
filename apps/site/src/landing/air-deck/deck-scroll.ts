import { between, clamp, easeInOut, follow, lerp, smooth } from "../motion/curves"
import { holdsStill, loadPicturesAhead, partsOf, scrolledThrough, whileNear } from "../motion/page-motion"
import { deckCamera, slidePlace } from "./deck-camera"

const bottleHeight = 397
const fullLevel = 0.985
const juiceRange = 0.885
const lowestLabel = 352
const waveStops = [0, 0.2, 0.4, 0.6, 0.8, 1]
const wavesPerSecond = 5
const highestWave = 0.026
const fastScroll = 9

export function playDeckScroll(section: HTMLElement): void {
  loadPicturesAhead(section)
  const part = partsOf(section)
  const pin = part("[data-pin]")
  const world = part("[data-world]")
  const opening = part("[data-opening]")
  const rise = part("[data-rise]")
  const chartCaption = part('[data-caption="chart"]')
  const deckCaption = part('[data-caption="deck"]')
  const slides = [...section.querySelectorAll<HTMLElement>("[data-slide]")]
  const juices = [...section.querySelectorAll<HTMLElement>("[data-juice]")]
  const labels = [...section.querySelectorAll<HTMLElement>("[data-share]")]
  const still = holdsStill()
  let view = { width: pin.clientWidth, height: pin.clientHeight }

  const fill = (progress: number, time: number, splash: number) =>
    labels.forEach((label, index) => {
      const share = Number(label.dataset.share)
      const poured = smooth(between(progress, 0.25 + index * 0.055, 0.42 + index * 0.055))
      const level = fullLevel - juiceRange * (share / 100) * poured
      const surface = waveStops.map((stop) => {
        const wave = Math.sin(stop * 7 + time * wavesPerSecond + index) * highestWave * splash * Math.sign(poured)
        return `${stop * 100}% ${((level + wave) * 100).toFixed(2)}%`
      })
      const juice = juices[index]
      if (juice !== undefined) {
        juice.style.clipPath = `polygon(${surface.join(", ")}, 100% 100%, 0 100%)`
        juice.style.visibility = poured > 0.01 ? "inherit" : "hidden"
      }
      label.textContent = String(Math.round(share * poured))
      label.style.top = `${Math.min(lowestLabel, level * bottleHeight + 14).toFixed(1)}px`
      label.style.opacity = String(between(poured, 0, 0.2))
    })

  const draw = (progress: number, time: number, splash: number) => {
    world.style.transform = deckCamera(view, progress)
    slides.forEach((slide, index) => {
      const { transform, shown } = slidePlace(view, index, progress)
      slide.style.transform = transform
      slide.style.visibility = shown ? "visible" : "hidden"
    })
    opening.style.transform = `translateY(${-62 * easeInOut(between(progress, 0.02, 0.24))}%)`
    opening.style.opacity = String(1 - between(progress, 0.1, 0.2))
    rise.style.opacity = String(between(progress, 0.6, 0.65))
    chartCaption.toggleAttribute("data-on", progress > 0.26 && progress < 0.64)
    deckCaption.toggleAttribute("data-on", progress > 0.86)
    fill(progress, time, splash)
  }

  const scrolled = scrolledThrough(section)
  let progress = still ? 1 : scrolled(0)
  let time = 0
  let splash = 0
  new ResizeObserver(() => {
    view = { width: pin.clientWidth, height: pin.clientHeight }
    draw(progress, time, splash)
  }).observe(pin)
  if (still) return

  whileNear(section, (seconds) => {
    const reached = scrolled(seconds)
    const speed = clamp((Math.abs(reached - progress) / Math.max(seconds, 0.001)) * fastScroll)
    time += seconds
    splash = lerp(splash, speed, follow(6, seconds))
    progress = reached
    draw(progress, time, splash)
  })
}
