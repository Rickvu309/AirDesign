import { type Shot, type Way, eased, filmed, held, joined, shotAt } from "@/present/cubes/cube-camera"
import { faded } from "@/present/cubes/cube-fade"
import type { CubeFrame } from "@/present/cubes/cube-frame"
import {
  type Scene,
  type Swarm,
  advance,
  building,
  burst,
  dropping,
  flying,
  resting,
  struck,
} from "@/present/cubes/cube-motion"
import { type CubePainter, cubePainter } from "@/present/cubes/cube-paint"
import { type CubeSound, cubeSound } from "@/present/cubes/cube-sound"
import type { Placed, Vec } from "@/present/cubes/cube-space"

export type Arrival = { readonly scene: Scene | undefined; readonly frame: CubeFrame; readonly layer: HTMLElement }
type Size = { readonly w: number; readonly h: number }
type Act = "build" | "fly" | "drop" | "burst" | "swung" | "still"
type On = Arrival & { swarm: Swarm }
type Swing = { turn: number; tilt: number; speed: number; held: boolean; wait: number; snaps: boolean }

const swinging = { perPixel: 0.5, stiff: 60, damp: 13, throws: 0.25, lean: 24, near: 0.05, keyRest: 900 }
const atRest = (): Swing => ({ turn: 0, tilt: 0, speed: 0, held: false, wait: 0, snaps: false })
const slowest = 0.05
const saidIn = { drag: 160, back: 260 }
const whole = 360

export class CubeShow {
  readonly #host: HTMLElement
  readonly #size: Size
  readonly #painter: CubePainter
  #on: On | null = null
  #act: Act = "still"
  #waiting: { readonly layer: HTMLElement; readonly go: () => void } | null = null
  #swing = atRest()
  #way: Way = 1
  #left: Shot = held
  #cut = false
  #sound: CubeSound | null = null
  readonly #hidden = new Map<HTMLElement, () => void>()
  readonly #quiet = new Map<HTMLElement, () => void>()
  #frame = 0
  #last: number | null = null

  constructor(host: HTMLElement, size: Size, painter: CubePainter) {
    this.#host = host
    this.#size = size
    this.#painter = painter
    Object.assign(painter.canvas.style, { position: "absolute", inset: "0", width: "100%", height: "100%" })
    host.append(painter.canvas)
  }

  arrive(next: Arrival | null, quiet: boolean, way: Way = 1) {
    const still = quiet || this.#painter.lost()
    for (const each of [this.#hidden, this.#quiet])
      for (const layer of each.keys()) if (!layer.isConnected) each.delete(layer)
    const scene = next?.scene
    const old = this.#on
    if (still || (scene === undefined && old === null)) {
      this.#swing = atRest()
      this.#on = next === null || scene === undefined ? null : { ...next, swarm: resting(scene) }
      if (this.#on === null) this.#restore()
      this.#settle()
      return
    }
    if (next !== null && scene !== undefined) {
      this.#hide(next)
      this.#hush(next, 0)
    }
    const go = () => {
      const from = old === null ? null : { ...old.swarm, scene: { ...old.swarm.scene, placed: this.#placed(old) } }
      const cut = this.#act !== "still"
      if (old !== null) this.#hide(old)
      this.#swing = atRest()
      this.#left = held
      this.#way = way
      this.#cut = cut
      if (next === null || scene === undefined) {
        this.#act = "drop"
        this.#on = { ...old!, swarm: dropping(from!) }
        this.#sound?.play(this.#act, this.#on.swarm)
        return
      }
      this.#act = from === null ? "build" : "fly"
      this.#on = { ...next, swarm: from === null ? building(scene) : flying(from, scene) }
      this.#sound?.play(this.#act, this.#on.swarm)
    }
    this.#waiting = { layer: next?.layer ?? this.#host, go }
    this.#run()
  }

  hit(x: number, y: number): Vec | null {
    if (this.#on === null || this.#act === "drop" || this.#painter.lost()) return null
    const at = this.#point(x, y)
    return struck(this.#on.swarm, this.#placed(this.#on), at.x, at.y)
  }

  burst(from: Vec) {
    if (this.#on === null) return
    this.#hide(this.#on)
    this.#left = this.#shot(this.#on.swarm)
    this.#act = "burst"
    burst(this.#on.swarm, from)
    this.#sound?.play(this.#act, this.#on.swarm)
    this.#run()
  }

  hold() {
    if (this.#on === null) return
    this.#hide(this.#on)
    this.#hush(this.#on, saidIn.drag)
    this.#swing.held = true
    this.#swing.speed = 0
  }

  swing(dx: number, dy: number, seconds: number) {
    if (this.#act === "still") this.#act = "swung"
    const swing = this.#swing
    const turned = -dx * swinging.perPixel
    swing.turn += turned
    swing.tilt = Math.max(-swinging.lean, Math.min(swinging.lean, swing.tilt + dy * swinging.perPixel))
    swing.speed = turned / Math.max(seconds, 1 / 120)
    this.#run()
  }

  release(still: boolean, rest = 0) {
    const swing = this.#swing
    swing.held = false
    swing.wait = rest / 1000
    swing.turn -= whole * Math.round((swing.turn + swing.speed * swinging.throws) / whole)
    swing.snaps = still
    this.#run()
  }

  nudge(turn: number, tilt: number, still: boolean) {
    this.hold()
    this.swing(-turn / swinging.perPixel, tilt / swinging.perPixel, Infinity)
    this.#swing.speed = 0
    this.release(still, swinging.keyRest)
  }

  listen(on: boolean) {
    if (on === (this.#sound !== null)) return
    this.#sound?.end()
    this.#sound = on ? (cubeSound() ?? null) : null
  }

  end() {
    this.listen(false)
    cancelAnimationFrame(this.#frame)
    this.#restore()
    this.#painter.end()
  }

  #restore() {
    for (const each of [this.#hidden, this.#quiet]) {
      for (const show of each.values()) show()
      each.clear()
    }
  }

  #point(x: number, y: number) {
    const box = this.#host.getBoundingClientRect()
    return { x: ((x - box.left) / box.width) * this.#size.w, y: ((y - box.top) / box.height) * this.#size.h }
  }

  #placed({ swarm }: On): Placed {
    const { view, x, y } = swarm.scene.placed
    const { turn, tilt } = this.#swing
    return filmed({ view: { ...view, turn: view.turn + turn, tilt: view.tilt + tilt }, x, y }, this.#shot(swarm))
  }

  #shot({ clock, lasts }: Swarm): Shot {
    return joined(shotAt(this.#act, lasts === 0 ? 1 : Math.min(1, clock / lasts), this.#way, this.#cut), this.#left)
  }

  #hide({ layer, frame }: Arrival) {
    if (!this.#hidden.has(layer)) this.#hidden.set(layer, faded(layer, frame.drawn, 0, 0))
  }

  #hush({ layer, frame }: Arrival, ms: number) {
    if (!this.#quiet.has(layer)) this.#quiet.set(layer, faded(layer, frame.said, ms === 0 ? 0 : 1, 0, ms))
  }

  #say({ layer, frame }: Arrival) {
    const show = this.#quiet.get(layer)
    if (show === undefined) return
    this.#quiet.delete(layer)
    show()
    const done = faded(layer, frame.said, 0, 1, saidIn.back)
    window.setTimeout(done, saidIn.back)
  }

  #settle() {
    if (this.#act !== "still") this.#sound?.hush()
    this.#act = "still"
    this.#left = held
    this.#host.dataset.cubesLive = this.#act
    this.#waiting = null
    this.#last = null
    this.#painter.clear()
    if (this.#on === null) return
    this.#hidden.get(this.#on.layer)?.()
    this.#hidden.delete(this.#on.layer)
    this.#say(this.#on)
  }

  #run() {
    this.#host.dataset.cubesLive = this.#act
    if (this.#frame !== 0) return
    this.#frame = requestAnimationFrame((now) => this.#step(now))
  }

  #swung(seconds: number): boolean {
    const swing = this.#swing
    swing.wait = Math.max(0, swing.wait - seconds)
    if (swing.held || swing.wait > 0) return true
    if (swing.snaps) Object.assign(swing, atRest())
    if (swing.turn === 0 && swing.tilt === 0) return false
    swing.speed += (-swinging.stiff * swing.turn - swinging.damp * swing.speed) * seconds
    swing.turn += swing.speed * seconds
    swing.tilt *= Math.exp(-seconds * swinging.damp * 0.6)
    const { near } = swinging
    if (Math.abs(swing.turn) > near || Math.abs(swing.speed) > 1 || Math.abs(swing.tilt) > near) return true
    Object.assign(swing, { turn: 0, tilt: 0, speed: 0 })
    return false
  }

  #step(now: number) {
    this.#frame = 0
    const seconds = Math.min(slowest, Math.max(0, now - (this.#last ?? now)) / 1000)
    this.#last = now
    const waiting = this.#waiting
    if (waiting !== null && waiting.layer.style.visibility !== "hidden") {
      this.#waiting = null
      waiting.go()
    }
    if (this.#painter.lost()) {
      this.#settle()
      return
    }
    const on = this.#on
    if (on === null) {
      if (this.#waiting !== null) this.#run()
      return
    }
    const moving = advance(on.swarm, seconds)
    this.#left = eased(this.#left, seconds)
    const swinging = this.#swung(seconds)
    if (!moving && !swinging && this.#waiting === null) {
      if (this.#act === "drop") this.#on = null
      this.#settle()
      return
    }
    if (!moving && this.#act !== "drop" && !this.#swing.held && this.#swing.wait === 0) this.#say(on)
    if (moving || swinging) this.#painter.draw(on.swarm, this.#placed(on), this.#size, this.#shade(on.swarm))
    this.#run()
  }

  #shade({ clock, lasts }: Swarm): number {
    if (this.#act === "burst" || lasts === 0) return 1
    const share = Math.min(1, clock / lasts)
    return this.#act === "drop" ? (1 - share) ** 2 : share ** 2
  }
}

export function cubeShow(host: HTMLElement, size: Size): CubeShow | undefined {
  const painter = cubePainter()
  return painter === undefined ? undefined : new CubeShow(host, size, painter)
}
