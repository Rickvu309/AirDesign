import { showtimeClock, showtimeCopy } from "@/copy/showtime-copy"
import type { Spark } from "../house/swarm"
import type { Cast, Seconds } from "./cast"
import { climb, flourish } from "./entrance"

const minute = 45
const hurryAt = 10
const boardSize = { w: 1440, h: 810 }
const sparkGap = 4

function countDown({ reel, board }: Cast, asked: AbortSignal): Seconds {
  const seconds = { left: minute }
  board.set({ clock: { text: showtimeClock(minute), late: false } })
  let passed = 0
  reel.frame((dt) => {
    if (asked.aborted || seconds.left === 0) return false
    passed += dt
    const left = Math.max(0, minute - Math.floor(passed))
    if (left === seconds.left) return true
    seconds.left = left
    const text = left > 0 ? showtimeClock(left) : showtimeCopy.theyWait
    board.set({ clock: { text, late: left <= hurryAt } })
    return true
  })
  return seconds
}

async function coughOnce({ reel, house, board, sound }: Cast, asked: AbortSignal): Promise<void> {
  await reel.wait(1500)
  if (asked.aborted) return
  const spot = -house.half * 0.62
  const [guest] = house.folk
    .filter(({ row }) => row === 0)
    .toSorted((one, other) => Math.abs(one.x - spot) - Math.abs(other.x - spot))
  if (guest === undefined) return
  sound.play("cough")
  guest.nod.speed = 5
  const at = house.onView(guest.x + guest.size * 0.6, guest.y + guest.size * 1.7, guest.z)
  board.set({ cough: { x: Math.max(12, at.x), y: at.y - 30 } })
  await reel.wait(2400)
  board.set({ cough: undefined })
}

function wrapped(pen: CanvasRenderingContext2D, words: string, width: number): readonly string[] {
  const lines = [""]
  for (const word of words.split(" ")) {
    const line = lines.at(-1)!
    const next = `${line} ${word}`.trim()
    if (line !== "" && pen.measureText(next).width > width) lines.push(word)
    else lines[lines.length - 1] = next
  }
  return lines
}

type Written = { readonly picture: HTMLCanvasElement; readonly sparks: readonly Spark[] }

function drawnWords({ parts, family }: Cast, words: string): Written {
  const picture = document.createElement("canvas")
  picture.width = boardSize.w
  picture.height = boardSize.h
  const pen = picture.getContext("2d", { willReadFrequently: true })!
  pen.fillStyle = "black"
  pen.fillRect(0, 0, boardSize.w, boardSize.h)
  const { ask, field } = parts
  if (ask === null || field === null) return { picture, sparks: [] }
  const frame = ask.getBoundingClientRect()
  const written = field.getBoundingClientRect()
  const scale = boardSize.w / frame.width
  const size = Number.parseFloat(getComputedStyle(field).fontSize) * scale
  pen.fillStyle = "white"
  pen.textAlign = "center"
  pen.textBaseline = "middle"
  pen.font = `660 ${String(size)}px ${family}`
  pen.letterSpacing = `${String(-0.045 * size)}px`
  const lines = wrapped(pen, words, (written.width - 2) * scale)
  const middle = (written.top - frame.top + written.height / 2) * scale
  for (const [at, line] of lines.entries())
    pen.fillText(line, boardSize.w / 2, middle + (at - (lines.length - 1) / 2) * size * 1.18)
  const { data } = pen.getImageData(0, 0, boardSize.w, boardSize.h)
  const sparks: Spark[] = []
  for (let y = 0; y < boardSize.h; y += sparkGap)
    for (let x = 0; x < boardSize.w; x += sparkGap)
      if (data[(y * boardSize.w + x) * 4]! > 140) sparks.push({ x: x / boardSize.w, y: y / boardSize.h })
  return { picture, sparks }
}

export type Asked = Written & { readonly words: string; readonly seconds: Seconds }

export async function askTopic(cast: Cast): Promise<Asked> {
  const { reel, house, board, sound, spot, parts } = cast
  const { aira, mood, tall } = house
  void (tall ? climb(cast) : reel.still ? undefined : flourish(cast))
  spot.wants = () => ({ x: tall ? 0 : aira.x * 0.55, y: 1.7, z: -1.3 })
  spot.power = 2.2
  const asked = new AbortController()
  void reel.wait(900).then(() => {
    if (!asked.signal.aborted) aira.hands = tall ? "wave" : "point"
  })
  let typed = 0
  board.typed = (words) => {
    typed = words.length
    sound.play("type")
    mood.bored = 0.55
    mood.wide = 0.5
    void reel.wait(120).then(() => (mood.wide = 0))
  }
  reel.frame(() => {
    if (asked.signal.aborted) return false
    mood.look.set(typed === 0 ? 0 : Math.sin(typed) * 0.6, 2.1, 11)
    const { x, y, w, h } = house.screenBox()
    const { ask, under } = parts
    if (ask !== null) {
      ask.style.width = `${String(w)}px`
      ask.style.height = `${String(h)}px`
      ask.style.transform = `translate(${String(x)}px, ${String(y)}px)`
    }
    if (under !== null) under.style.top = `${String(y + h + (tall ? 22 : 16))}px`
    return true
  })
  sound.crowd(0.12)
  const seconds = countDown(cast, asked.signal)
  void coughOnce(cast, asked.signal)
  const words = await board.ask("topic")
  asked.abort()
  return { ...drawnWords(cast, words), words, seconds }
}
