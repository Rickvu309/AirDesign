import { between } from "../motion/curves"
import type { AiraMood } from "./hero-aira"
import { heroScenes } from "./hero-scenes-art"

const sceneSeconds = 4.7
const askSeconds = 1.7
const readySeconds = 0.45
const sentSeconds = 0.12
const askStarts = sceneSeconds - askSeconds
const throwSeconds = 0.3
const duckSeconds = 0.85
const cheerSeconds = 1.9

export type HeroTurn = {
  readonly scene: number
  readonly before: number | undefined
  readonly next: number
  readonly seconds: number
}

const sceneAfter = (scene: number) => (scene + 1) % heroScenes.length

export const showStart: HeroTurn = { scene: 0, before: undefined, next: 1, seconds: 0 }

export const settledOn = (scene: number): HeroTurn => ({
  scene,
  before: undefined,
  next: sceneAfter(scene),
  seconds: askStarts,
})

export function nextTurn(turn: HeroTurn, seconds: number): HeroTurn {
  const reached = turn.seconds + seconds
  if (reached < sceneSeconds) return { ...turn, seconds: reached }
  return { scene: turn.next, before: turn.scene, next: sceneAfter(turn.next), seconds: reached - sceneSeconds }
}

export const askFor = (turn: HeroTurn, scene: number): HeroTurn => ({
  ...turn,
  next: scene,
  seconds: Math.max(turn.seconds, askStarts),
})

export const askOf = (scene: number) => heroScenes[scene]?.ask ?? ""

const typedShare = ({ seconds }: HeroTurn) => between(seconds, askStarts, sceneSeconds - readySeconds)

export const askReady = (turn: HeroTurn) => typedShare(turn) === 1 && turn.seconds <= sceneSeconds - sentSeconds

export function askShown(turn: HeroTurn): string {
  if (turn.seconds > sceneSeconds - sentSeconds) return ""
  const ask = askOf(turn.next)
  return ask.slice(0, Math.ceil(typedShare(turn) * ask.length))
}

export function airaMood(turn: HeroTurn): AiraMood {
  const share = typedShare(turn)
  if (share > 0 && share < 1) return "type"
  if (share === 1 || turn.seconds < throwSeconds) return "throw"
  if (heroScenes[turn.scene]?.name === "bite" && turn.seconds < duckSeconds) return "duck"
  return turn.seconds < cheerSeconds ? "cheer" : "idle"
}
