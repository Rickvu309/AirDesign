import { LinearSRGBColorSpace, Material, Mesh, PerspectiveCamera, Points, Vector3, WebGLRenderer } from "three"
import { lerp, toward } from "../curves"
import type { Reel } from "../reel"
import { castAira } from "./aira"
import { hangBeams, hangDust } from "./beams"
import { hangCloth } from "./cloth"
import { seatCrowd } from "./crowd"
import { createLens } from "./lens"
import { buildRoom } from "./room"
import { rollScreens, type Picture } from "./screens"
import { buildHouse, firstCam, type View } from "./set"
import { hangSign } from "./sign"
import { hangParty, releaseSwarm, type Spark, type Swarm } from "./swarm"

export type Pointer = { x: number; y: number; moved: boolean }
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Theatre = ReturnType<typeof openTheatre>

type Doors = {
  readonly canvas: HTMLCanvasElement
  readonly context: WebGL2RenderingContext
  readonly reel: Reel
  readonly view: View
  readonly pointer: Pointer
  readonly pixels: number
  readonly family: string
}

const slowFrame = 0.024
const crawling = 0.1
const settling = 20
const stillRest = 0.25
const roughest = 0.7

export function drawnWithoutCard(context: WebGL2RenderingContext): boolean {
  const named = context.getExtension("WEBGL_debug_renderer_info")
  if (named === null) return false
  return /swiftshader|llvmpipe|software|basic render/i.test(String(context.getParameter(named.UNMASKED_RENDERER_WEBGL)))
}

export function openTheatre({ canvas, context, reel, view, pointer, pixels, family }: Doors) {
  const { still } = reel
  const renderer = new WebGLRenderer({ canvas, context, antialias: false })
  renderer.outputColorSpace = LinearSRGBColorSpace
  renderer.setClearColor(0, 1)
  const house = buildHouse(view, still)
  const { scene, lamps, tall, lite, screen } = house
  const cam = firstCam(tall)
  const camera = new PerspectiveCamera(cam.fov, 1, 0.1, 60)
  const lens = createLens(renderer)
  const pxh = { value: 800 }
  const cloth = hangCloth(house)
  const room = buildRoom(house)
  const beams = hangBeams(house)
  const dust = hangDust(house)
  const crowd = seatCrowd(house, cam)
  const aira = castAira(house)
  const screens = rollScreens(house)
  const main = screens.screen(-1.6, true)
  const wings = [screens.screen(-1.75, false), screens.screen(-1.75, false)] as const
  const sign = hangSign(house, family)
  const party = hangParty(house, pxh)
  const held = { x: 0, y: 0 }
  const at = new Vector3()
  let swarm: Swarm | undefined
  let quality = Math.min(pixels, lite ? 2 : 1.6)
  let pace = 0
  let seen = 0
  let rest = 0
  let drew = false

  const size = () => {
    rest = 0
    drew = false
    const [w, h] = [Math.floor(view.w * quality), Math.floor(view.h * quality)]
    renderer.setPixelRatio(quality)
    renderer.setSize(view.w, view.h, false)
    lens.size(w, h)
    room.size(w, h)
    dust.dpr.value = (h / 800) * 1.6
    pxh.value = h
    camera.aspect = view.w / view.h
    camera.updateProjectionMatrix()
  }
  size()

  const keepPace = (dt: number) => {
    seen += 1
    if (still && dt > crawling && quality > roughest) {
      quality = roughest
      return size()
    }
    if (seen < settling) return
    pace = lerp(pace, dt, 0.06)
    if (pace <= slowFrame || quality <= roughest) return
    quality = Math.max(roughest, quality * 0.85)
    pace = slowFrame / 2
    seen = 0
    size()
  }

  const aimCamera = (dt: number, time: number) => {
    const ease = toward(3, dt)
    const hold = pointer.moved && !still ? theatre.sway : 0
    held.x = lerp(held.x, ((pointer.x / view.w) * 2 - 1) * hold, ease)
    held.y = lerp(held.y, ((pointer.y / view.h) * 2 - 1) * hold, ease)
    const live = still ? 0 : 1
    camera.position.set(
      cam.x + live * (held.x * 0.28 + Math.sin(time * 0.31) * 0.05 + Math.sin(time * 47) * cam.shake * 0.05),
      cam.y + live * (held.y * -0.1 + Math.sin(time * 0.43 + 1) * 0.03 + Math.cos(time * 53) * cam.shake * 0.06),
      cam.z,
    )
    camera.up.set(Math.sin(cam.roll), Math.cos(cam.roll), 0)
    camera.lookAt(live * held.x * 0.06, cam.aimY, 0)
    camera.updateMatrixWorld()
    cam.shake *= Math.exp(-dt * 5)
  }

  const onView = (x: number, y: number, z: number) => {
    at.set(x, y, z).project(camera)
    return { x: ((at.x + 1) / 2) * view.w, y: ((1 - at.y) / 2) * view.h }
  }

  const theatre = {
    ...house,
    cam,
    cloth,
    beams,
    aira: aira.pose,
    mood: crowd.mood,
    folk: crowd.folk,
    blank: screens.blank,
    main,
    wings,
    letters: sign.letters,
    spell: sign.spell.bind(sign),
    bloom: lens.grade.bloom,
    stir: dust.stir,
    party: party.t,
    sway: 1,
    size,
    onView,
    screenBox(): Box {
      const { position, scale } = main.group
      const [halfW, halfH] = [(screen.w / 2) * scale.x, (screen.h / 2) * scale.y]
      const from = onView(position.x - halfW, position.y + halfH, position.z)
      const to = onView(position.x + halfW, position.y - halfH, position.z)
      return { x: from.x, y: from.y, w: to.x - from.x, h: to.y - from.y }
    },
    release(picture: Picture, words: readonly Spark[]): Swarm {
      swarm = releaseSwarm(house, { eyes: crowd.eyes, words, picture, dpr: dust.dpr, pxh })
      return swarm
    },
    draw(dt: number, time: number) {
      lamps.uTime.value = still ? 3 : time
      aimCamera(dt, time)
      beams.draw()
      crowd.draw(dt, time)
      sign.draw(dt, time)
      aira.draw()
      const { x, y, z, s, on } = aira.pose
      room.airaShadow.set(x, z, s * 0.5, on ? 0.75 * Math.min(1, Math.max(0, 1 - y * 0.8)) : 0)
      const stand = main.group
      room.screenShadow.set(stand.position.x, stand.position.z - 0.1, screen.w * 0.52, stand.visible ? 0.5 : 0)
      if (drew) rest = Math.max(stillRest, dt * 2)
      if (drew || !still) keepPace(dt / reel.speed)
      rest -= dt
      drew = still && rest <= 0
      if (still && !drew) return
      party.points.visible = dust.points.visible = false
      room.reflect(renderer, camera)
      party.points.visible = party.t.value > 0
      dust.points.visible = true
      lens.draw(scene, camera, still ? 0 : time)
    },
    close() {
      swarm?.end()
      scene.traverse((each) => {
        if (!(each instanceof Mesh || each instanceof Points)) return
        each.geometry.dispose()
        for (const material of [each.material].flat()) if (material instanceof Material) material.dispose()
      })
      lens.end()
      room.end()
      renderer.dispose()
    },
  }
  return theatre
}
