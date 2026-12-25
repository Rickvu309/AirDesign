import { lerp } from "../motion/curves"
import { holdsStill, partsOf, pauseSwitch, whileNear } from "../motion/page-motion"
import { newTrip, pressing, shareThere, travel, type Trip } from "./agent-trips"
import { agents } from "./poster-art"

type AgentKey = (typeof agents)[number]["key"]
type Spot = readonly [number, number]

const waits: Record<AgentKey, Spot> = { hot: [-0.03, 0.66], spanish: [0.46, 0.985], price: [0.86, 0.6] }
const works: Record<AgentKey, Spot> = { hot: [0.74, 0.14], spanish: [0.3, 0.8], price: [0.88, 0.4] }
const smallPoster = 420
const firstWait = 1
const betweenTrips = 2.5
const restAfterRound = 4.4

export function playAgentsPoster(section: HTMLElement): void {
  const part = partsOf(section)
  const poster = part("[data-poster]")
  const worded = [...poster.querySelectorAll<HTMLElement>("[data-when]")]
  const still = holdsStill()
  const on: Record<AgentKey, boolean> = { hot: false, spanish: false, price: false }
  const trips: Record<AgentKey, Trip | undefined> = { hot: undefined, spanish: undefined, price: undefined }
  const cursors = agents.map(({ key }) => ({
    key,
    cursor: part(`[data-cursor="${key}"]`),
    button: part(`[data-agent="${key}"]`),
  }))

  const show = () => {
    const now = [on.hot ? "hot" : "cold", on.spanish ? "spanish" : "english"]
    section.toggleAttribute("data-hot", on.hot)
    section.toggleAttribute("data-price", on.price)
    worded.forEach((words) =>
      words.toggleAttribute("data-off", !(words.dataset.when ?? "").split(" ").every((word) => now.includes(word))),
    )
    cursors.forEach(({ key, button }) => button.setAttribute("aria-pressed", String(on[key])))
  }

  const place = (seconds: number, time: number) => {
    const { clientWidth: width, clientHeight: height } = poster
    cursors.forEach(({ key, cursor }, index) => {
      const trip = trips[key]
      if (trip !== undefined) {
        const next = travel(trip, seconds)
        trips[key] = next.trip
        if (next.changesNow) {
          on[key] = !on[key]
          show()
        }
      }
      const going = trips[key]
      const there = going === undefined ? 0 : shareThere(going)
      const [waitX, waitY] = waits[key]
      const [workX, workY] = works[key]
      const small = width < smallPoster
      const restX = (small ? Math.min(0.6, waitX) : waitX) + Math.sin(time * 0.9 + index * 3) * 0.018
      const restY = (small ? Math.min(0.88, waitY) : waitY) + Math.cos(time * 0.7 + index * 3) * 0.014
      const x = lerp(restX, workX, there) * width
      const y = (lerp(restY, workY, there) - Math.sin(there * Math.PI) * 0.04) * height
      cursor.style.transform = `translate(${x}px, ${y}px) scale(${going !== undefined && pressing(going) ? 0.82 : 1})`
    })
  }

  show()
  place(0, 0)
  new ResizeObserver(() => place(0, 0)).observe(poster)
  if (still) {
    cursors.forEach(({ key, button }) =>
      button.addEventListener("click", () => {
        on[key] = !on[key]
        show()
      }),
    )
    return
  }

  const paused = pauseSwitch(part<HTMLButtonElement>("[data-demo-pause]"))
  let touring = true
  let wait = firstWait
  let stop = 0
  let time = 0

  cursors.forEach(({ key, button }) =>
    button.addEventListener("click", () => {
      const trip = trips[key]
      const tourIsOnItsWay = touring && trip !== undefined && !trip.changed
      touring = false
      if (tourIsOnItsWay) return
      trips[key] = trip === undefined ? newTrip : { ...trip, again: !trip.again }
    }),
  )

  whileNear(section, (seconds) => {
    const resting = paused()
    if (!resting) time += seconds
    if (touring && !resting) {
      wait -= seconds
      const next = agents[stop % agents.length]
      if (wait < 0 && next !== undefined) {
        trips[next.key] = newTrip
        stop += 1
        wait = stop % agents.length === 0 ? restAfterRound : betweenTrips
      }
    }
    if (!resting || !touring) place(seconds, time)
  })
}
