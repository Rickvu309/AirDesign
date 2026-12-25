import { holdsStill, loadPicturesAhead, partsOf, whileNear } from "../motion/page-motion"
import { heapStep, hop, layRod, nearestShare, pointOn, restsAfter, settle, turnOf, type Hold, type Rod } from "./heap"
import { toys, toysOnPhone, type Toy } from "./toys"

type Piece = { readonly toy: Toy; readonly picture: HTMLElement; readonly width: number; readonly rod: Rod }

const phoneBelow = 700
const resizeWorthADrop = 40
const tapMs = 220
const roomAroundButton = 14
const startsAt = 0.55

export function playFinale(section: HTMLElement): void {
  loadPicturesAhead(section)
  const part = partsOf(section)
  const begin = part("[data-begin]")
  const hint = part("[data-hint]")
  const pictures = [...section.querySelectorAll<HTMLElement>("[data-toy]")]
  const still = holdsStill()
  let room = { width: 0, height: 0 }
  let knob: { x: number; y: number; radius: number } | undefined
  let unit = 0
  let pieces: Piece[] = []
  let hold: Hold | undefined
  let untouched = 0
  let falling = still

  const showToys = () => pictures.forEach((picture, index) => (picture.hidden = !falling || index >= pieces.length))

  const inRoom = (event: PointerEvent) => {
    const { left, top } = section.getBoundingClientRect()
    return { x: event.clientX - left, y: event.clientY - top }
  }

  const draw = () =>
    pieces.forEach(({ toy, picture, width, rod }) => {
      const { x, y } = pointOn(rod, 0.5)
      const turn = (turnOf(rod) * 180) / Math.PI - toy.axis
      picture.style.transform = `translate(${x - width / 2}px, ${y - (width * toy.ratio) / 2}px) rotate(${turn}deg)`
    })

  const drop = () => {
    const box = section.getBoundingClientRect()
    room = { width: section.clientWidth, height: section.clientHeight }
    const phone = room.width < phoneBelow
    const top = begin.getBoundingClientRect().top - box.top
    const bottom = hint.getBoundingClientRect().bottom - box.top
    knob = phone
      ? undefined
      : {
          x: room.width / 2,
          y: (top + bottom) / 2,
          radius: Math.max(begin.offsetWidth, hint.offsetWidth, bottom - top) / 2 + roomAroundButton,
        }
    const size = Math.min(room.width * 0.96, room.height * 1.4) * (phone ? 1.32 : 1)
    if (pieces.length > 0 && Math.abs(size - unit) < resizeWorthADrop) return
    unit = size
    hold = undefined
    untouched = 0
    const shown = phone ? toysOnPhone : toys.length
    pieces = toys.slice(0, shown).flatMap((toy, index) => {
      const picture = pictures[index]
      if (picture === undefined) return []
      const width = toy.width * unit
      picture.style.width = `${width}px`
      const from = { x: room.width * (0.12 + 0.76 * ((index * 0.38) % 1)), y: -room.height * (0.25 + index * 0.2) }
      const turn = ((toy.axis + ((index * 67) % 90) - 45) * Math.PI) / 180
      return [{ toy, picture, width, rod: layRod(toy.radius * width, Math.max(2, toy.arm * width), from, turn) }]
    })
    if (still) for (let step = 0; step * heapStep < restsAfter; step += 1) settle(rods(), room, step * heapStep, knob)
    showToys()
    draw()
  }

  const rods = () => pieces.map(({ rod }) => rod)

  drop()
  new ResizeObserver(drop).observe(section)
  if (still) return

  pictures.forEach((picture, index) => {
    let grabbedAt = 0
    let grip = { x: 0, y: 0 }
    picture.addEventListener("pointerdown", (event) => {
      const rod = pieces[index]?.rod
      if (rod === undefined || event.button !== 0) return
      picture.setPointerCapture(event.pointerId)
      event.preventDefault()
      grabbedAt = event.timeStamp
      const hand = inRoom(event)
      const share = nearestShare(rod, hand)
      const held = pointOn(rod, share)
      grip = { x: held.x - hand.x, y: held.y - hand.y }
      hold = { rod, share, to: held }
    })
    picture.addEventListener("pointermove", (event) => {
      if (hold === undefined || hold.rod !== pieces[index]?.rod) return
      const hand = inRoom(event)
      hold.to = { x: hand.x + grip.x, y: hand.y + grip.y }
    })
    picture.addEventListener("pointerup", (event) => {
      const rod = pieces[index]?.rod
      if (rod !== undefined && event.timeStamp - grabbedAt < tapMs) hop(rod, index % 2 === 0 ? -2 : 2)
    })
    for (const end of ["pointerup", "pointercancel"])
      picture.addEventListener(end, () => {
        hold = undefined
        untouched = 0
      })
  })

  let spare = 0
  whileNear(section, (seconds) => {
    if (!falling && section.getBoundingClientRect().top < innerHeight * startsAt) {
      falling = true
      showToys()
    }
    if (!falling || (hold === undefined && untouched > restsAfter)) return
    untouched = hold === undefined ? untouched + seconds : 0
    for (spare += seconds; spare > heapStep; spare -= heapStep) settle(rods(), room, untouched, knob, hold)
    draw()
  })
}
