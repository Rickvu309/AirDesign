import {
  CanvasTexture,
  Color,
  DepthTexture,
  DirectionalLight,
  FloatType,
  HalfFloatType,
  LinearFilter,
  LinearSRGBColorSpace,
  NearestFilter,
  NoToneMapping,
  PCFShadowMap,
  PerspectiveCamera,
  PMREMGenerator,
  type Scene,
  SpotLight,
  Vector2,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
} from "three"
import type { Eye } from "../pose/eye.js"
import { fract, radians } from "../pose/numbers.js"
import type { Air } from "./air.js"
import { asLit, daylight } from "./evened.js"
import { addShader, copyShader, depthShader, filmShader, finishShader, type Pass, passes } from "./passes.js"
import { blurOn, type Rig, rigLamps } from "./rig.js"
import { skyShare, studioOf, type StudioPlan, whiteRoom } from "./studio.js"
import { type Window, windowLight } from "./window.js"

export type Moment =
  | { readonly when: "alone" | "open" | "close" }
  | { readonly when: "between"; readonly share: number }

export type Size = { readonly width: number; readonly height: number }

type Lamp = {
  readonly toward: (frame: number) => Vector3
  readonly wide: number
  readonly power?: number
  readonly tint?: readonly [number, number, number]
}
export type StageLight = {
  readonly lamp: Lamp
  readonly sky: number
  readonly window: (frame: number) => Window
  readonly air?: Air
  readonly farthest?: number
}

export type Stage = StageLight & {
  readonly scene: Scene
  readonly ground: string
  readonly pose: (frame: number, moment: Moment) => void
  readonly eye: (frame: number) => Eye
  readonly open?: (frame: number) => number
  readonly seen: (camera: PerspectiveCamera, eye: Eye) => void
  readonly reach: () => { readonly at: Vector3; readonly radius: number }
  readonly samples?: number
  readonly rig?: Rig
  readonly plain?: (frame: number) => number
}

const sky = 3
const shadowPixels = { small: 1024, large: 2048 }
const smallPicture = 480
const lampPower = 2.1
const white = [1, 1, 1] as const
const lampReach = 1.1
const shadowReach = 0.21
const lensWidth = 0.0065
const clearTexels = 3
const grain = 0.012
const shutterOpen = 0.5
const heldSizes = 3
const heldRooms = 3
const skyBlur = { radius: 5, bias: 0.0012 }

const rooted = (() => {
  let x = 2
  for (let round = 0; round < 40; round++) x = (1 + x) ** (1 / 7)
  return Array.from({ length: 6 }, (_, at) => fract((1 / x) ** (at + 1)))
})()

function halves(index: number): number {
  let value = 0
  for (let rest = index, share = 0.5; rest > 0; rest >>= 1, share /= 2) if (rest & 1) value += share
  return value
}

const disc = (u: number, v: number): readonly [number, number] => {
  const out = Math.sqrt(u)
  return [out * Math.cos(v * 2 * Math.PI), out * Math.sin(v * 2 * Math.PI)]
}

const centred = (value: number) => fract(value + 0.5) - 0.5

function targetsOf(width: number, height: number) {
  const exact = { minFilter: NearestFilter, magFilter: NearestFilter } as const
  const one = new WebGLRenderTarget(width, height, { type: HalfFloatType, ...exact })
  one.depthTexture = new DepthTexture(width, height, FloatType)
  const bare = { type: FloatType, depthBuffer: false } as const
  const sum = new WebGLRenderTarget(width, height, { ...bare, minFilter: LinearFilter, magFilter: LinearFilter })
  const depth = new WebGLRenderTarget(width, height, { ...bare, ...exact })
  return { width, height, one, sum, depth }
}
type Targets = ReturnType<typeof targetsOf>
type Use = "film" | "live" | "still" | "shown"
type Room = { readonly sample: Air["sample"]; readonly light: WebGLRenderTarget }
type Begun = {
  readonly stage: Stage
  readonly frame: number
  readonly targets: Targets
  readonly use: Use
  done: number
}

const clearOfItself = (radius: number, { shadow }: DirectionalLight | SpotLight) =>
  (clearTexels * 2 * radius) / shadow.mapSize.x

export function openShow(canvas: OffscreenCanvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" })
  renderer.setPixelRatio(1)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap
  renderer.toneMapping = NoToneMapping
  renderer.outputColorSpace = LinearSRGBColorSpace
  const draw = passes(renderer)
  const rooms = new Map<StudioPlan | Air, Room>()
  const add = draw.over(addShader, { picture: null }, true)
  const keepDepth = draw.over(depthShader, { depth: null, near: 0, far: 1 })
  const usual = {
    sum: null,
    depth: null,
    pixel: new Vector2(),
    seed: 0,
    blur: 0,
    exposure: 1,
    focus: 1,
    count: 1,
    grade: 1,
    grain,
  }
  const finish = draw.over(finishShader, usual)
  const develop = draw.over(filmShader, { ...usual, pixel: new Vector2(), contrast: 0, colour: 1, edges: 0 })
  const lights = Array.from({ length: sky }, () => {
    const light = new DirectionalLight()
    light.layers.enableAll()
    light.castShadow = true
    return light
  })
  const lamp = new SpotLight()
  lamp.castShadow = true
  lamp.shadow.radius = 2
  lamp.shadow.bias = -0.0005
  lamp.penumbra = 0.2
  const spots = rigLamps()
  const window = windowLight()
  lamp.map = window.texture
  const camera = new PerspectiveCamera()
  const right = new Vector3()
  const up = new Vector3()
  const away = new Vector3()
  const side = new Vector3()
  const top = new Vector3()
  const upright = new Vector3(0, 1, 0)
  const held = new Map<string, Targets>()
  let on: Begun | null = null
  const resting = new Set<Targets>()
  let glided = false

  function targetsFor(use: Use, width: number, height: number): Targets {
    const key = `${use} ${width}x${height}`
    const found = held.get(key) ?? targetsOf(width, height)
    held.delete(key)
    held.set(key, found)
    for (const [old, targets] of held) {
      if (held.size <= heldSizes) break
      if (resting.has(targets)) continue
      for (const target of [targets.one, targets.sum, targets.depth]) target.dispose()
      held.delete(old)
    }
    return found
  }

  function sizeShadows(height: number) {
    const pixels = height <= smallPicture ? shadowPixels.small : shadowPixels.large
    for (const { shadow } of [...lights, lamp]) {
      if (shadow.mapSize.x === pixels) continue
      shadow.mapSize.set(pixels, pixels)
      shadow.map?.dispose()
      shadow.map = null
    }
  }

  function roomFor(plan: StudioPlan | Air): Room {
    const found = rooms.get(plan)
    if (found !== undefined) return found
    for (const [old, { light }] of rooms) {
      if (rooms.size < heldRooms) break
      if (old === whiteRoom) continue
      light.dispose()
      rooms.delete(old)
    }
    const around = "sample" in plan ? plan : studioOf(plan)
    const prefilter = new PMREMGenerator(renderer)
    const room = { sample: around.sample, light: prefilter.fromEquirectangular(around.texture) }
    prefilter.dispose()
    if (around !== plan) around.texture.dispose()
    rooms.set(plan, room)
    return room
  }

  function hang(
    { scene, reach, lamp: sun, sky: soft, rig, air }: Stage,
    frame: number,
    pass: number,
    spread: readonly number[],
  ) {
    const { at, radius } = reach()
    const room = roomFor(air ?? rig?.room ?? whiteRoom)
    const share = rig === undefined ? (air === undefined ? skyShare : 1) * soft : rig.strength(frame)
    const blur = rig === undefined ? skyBlur : { radius: rig.softness * blurOn(pass), bias: rig.bias }
    scene.environmentIntensity = share
    lights.forEach((light, index) => {
      const turn = pass * sky + index + 1
      light.color.setRGB(1, 1, 1)
      light.intensity =
        (room.sample(
          fract(0.5 + turn * 0.7548776662466927),
          fract(0.5 + turn * 0.5698402909980532),
          away,
          light.color,
        ) *
          share) /
        sky
      light.shadow.radius = blur.radius
      light.shadow.bias = -blur.bias
      light.position.copy(at).addScaledVector(away, radius * 2)
      light.target.position.copy(at)
      light.target.updateMatrixWorld()
      const view = light.shadow.camera
      view.left = view.bottom = -radius
      view.right = view.top = radius
      view.near = 0
      view.far = radius * 4
      view.updateProjectionMatrix()
      light.shadow.normalBias = rig === undefined ? clearOfItself(radius, light) : 0
      light.shadow.intensity = rig === undefined && away.y < 0 ? 0 : 1
    })
    const [across, rise] = disc(spread[4]!, spread[5]!)
    lamp.visible = rig === undefined
    if (rig !== undefined) {
      spots.hang(scene, rig.lamps(frame), pass, [across, rise], lights[0]!.shadow.mapSize.x)
      return
    }
    spots.hide()
    const { wide, power = lampPower, tint } = sun
    const toward = sun.toward(frame)
    lamp.shadow.normalBias = clearOfItself(radius, lamp)
    const far = radius * 5
    side.crossVectors(toward, upright).normalize()
    top.crossVectors(side, toward)
    lamp.position
      .copy(at)
      .addScaledVector(toward, far)
      .addScaledVector(side, across * far * wide)
      .addScaledVector(top, rise * far * wide)
    lamp.target.position.copy(at)
    lamp.target.updateMatrixWorld()
    lamp.intensity = power * far * far
    lamp.color.setRGB(...(tint ?? white))
    lamp.angle = Math.atan(lampReach)
    lamp.shadow.focus = Math.atan(shadowReach) / lamp.angle
    lamp.shadow.camera.near = far - radius * 1.6
    lamp.shadow.camera.far = far + radius * 1.6
    lamp.shadow.camera.updateProjectionMatrix()
  }

  function aimCamera(eye: Eye, spread: readonly number[], { width, height }: Size, farthest = 0, soft = 1) {
    camera.near = Math.max(0.02, eye.focus * 0.02)
    camera.far = Math.max(120, eye.focus * 1.6, farthest)
    camera.fov = eye.degrees
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    camera.position.copy(eye.at)
    camera.up.copy(eye.up)
    camera.lookAt(eye.look)
    camera.updateMatrixWorld()
    right.setFromMatrixColumn(camera.matrixWorld, 0)
    up.setFromMatrixColumn(camera.matrixWorld, 1)
    const [across, rise] = disc(spread[0]!, spread[1]!).map((value) => value * lensWidth * eye.lens * eye.focus) as [
      number,
      number,
    ]
    camera.position.addScaledVector(right, across).addScaledVector(up, rise)
    camera.updateMatrixWorld()
    const { elements } = camera.projectionMatrix
    elements[8] = (-elements[0]! * across) / eye.focus + (centred(spread[2]!) * 2 * soft) / width
    elements[9] = (-elements[5]! * rise) / eye.focus + (centred(spread[3]!) * 2 * soft) / height
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
  }

  function dress({ scene, ground, sky: soft, rig, air }: Stage, height: number) {
    scene.environment = roomFor(air ?? rig?.room ?? whiteRoom).light.texture
    if (lamp.parent !== scene) {
      scene.add(...lights, ...lights.map(({ target }) => target), lamp, lamp.target)
    }
    asLit.value = air === undefined ? 0 : 1
    daylight.value = soft
    scene.background = new Color(ground)
    sizeShadows(height)
    glided = false
  }

  function start(use: Use, stage: Stage, frame: number, { width, height }: Size) {
    dress(stage, height)
    const targets = targetsFor(use, width, height)
    renderer.setRenderTarget(targets.sum)
    renderer.setClearColor(0, 0)
    renderer.clear()
    window.paint(stage.window(frame + 0.5))
    on = { stage, frame, targets, done: 0, use }
  }

  async function aside(work: () => Promise<Stage>) {
    const begun = on
    if (begun !== null) resting.add(begun.targets)
    try {
      const stage = await work()
      if (begun === null) return
      dress(stage, begun.targets.height)
      window.paint(stage.window(begun.frame + 0.5))
      on = { ...begun, stage }
    } finally {
      if (begun !== null) resting.delete(begun.targets)
    }
  }

  function before(draws: NonNullable<Rig["before"]>, { scene }: Stage, { width, height }: Targets) {
    const { background } = scene
    scene.background = null
    renderer.shadowMap.autoUpdate = !draws({ renderer, scene, camera, width, height })
    scene.background = background
    renderer.setClearColor(0, 0)
  }

  function more(count: number) {
    if (on === null) return
    const { stage, frame, targets } = on
    const middle = frame + 0.5
    const open = shutterOpen * (stage.open?.(middle) ?? 1)
    if (!glided && on.done + count > 2) {
      stage.pose(middle - open / 2, { when: "open" })
      stage.pose(middle + open / 2, { when: "close" })
      glided = true
    }
    for (let last = on.done + count; on.done < last; on.done++) {
      const pass = on.done
      const share = fract(halves(pass) + 0.5)
      const at = middle + (share - 0.5) * open
      const spread = rooted.map((root) => fract(pass * root))
      stage.pose(at, glided ? { when: "between", share } : { when: "alone" })
      const eye = stage.eye(at)
      aimCamera(eye, spread, targets, stage.farthest, 1 - (stage.plain?.(at) ?? 0))
      stage.seen(camera, eye)
      hang(stage, at, pass, spread)
      if (stage.rig?.before !== undefined) before(stage.rig.before, stage, targets)
      renderer.setRenderTarget(targets.one)
      renderer.render(stage.scene, camera)
      renderer.shadowMap.autoUpdate = true
      renderer.autoClear = false
      add.uniforms.picture!.value = targets.one.texture
      add.run(targets.sum)
      if (pass === 0) {
        Object.assign(keepDepth.uniforms, {
          depth: { value: targets.one.depthTexture },
          near: { value: camera.near },
          far: { value: camera.far },
        })
        keepDepth.run(targets.depth)
      }
      renderer.autoClear = true
    }
  }

  function end(into: WebGLRenderTarget | null) {
    if (on === null) return
    const { stage, frame, targets, done, use } = on
    const { focus, degrees, lens, exposure = 1 } = stage.eye(frame + 0.5)
    const last: Pass = stage.rig === undefined ? finish : develop
    const { uniforms } = last
    uniforms.sum!.value = targets.sum.texture
    uniforms.depth!.value = targets.depth.texture
    ;(uniforms.pixel!.value as Vector2).set(1 / targets.width, 1 / targets.height)
    uniforms.seed!.value = Math.floor(frame) % 997
    uniforms.count!.value = done
    const finished = 1 - (stage.plain?.(frame + 0.5) ?? 0)
    uniforms.grade!.value = use === "shown" || stage.air !== undefined ? 0 : finished
    uniforms.grain!.value = grain * finished
    uniforms.focus!.value = focus
    uniforms.exposure!.value = exposure
    uniforms.blur!.value = (lensWidth * lens * focus * targets.height * 0.5) / Math.tan((degrees * radians) / 2)
    if (stage.rig !== undefined) {
      const { contrast, colour, edges, grain } = stage.rig.film
      for (const [name, value] of Object.entries({ contrast, colour, edges, grain })) uniforms[name]!.value = value
    }
    if (into === null) renderer.setSize(targets.width, targets.height, false)
    last.run(into)
  }

  function still(stage: Stage, frame: number, size: Size) {
    const eye = stage.eye(frame + 0.5)
    aimCamera(eye, [0, 0, 0, 0], size, stage.farthest)
    stage.seen(camera, eye)
    return camera
  }

  let sheet: CanvasTexture<OffscreenCanvas> | null = null
  const copy = draw.texels(copyShader, { sheet: null })

  function flat(from: OffscreenCanvas, into: WebGLRenderTarget) {
    if (sheet?.image !== from) {
      sheet?.dispose()
      sheet = new CanvasTexture(from)
      sheet.generateMipmaps = false
      sheet.minFilter = sheet.magFilter = NearestFilter
    }
    sheet.needsUpdate = true
    copy.uniforms.sheet!.value = sheet
    copy.run(into)
  }

  return { renderer, still, draw, flat, start, aside, more, end, passesDone: () => on?.done ?? 0 }
}

export type Show = ReturnType<typeof openShow>
