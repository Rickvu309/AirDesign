import {
  type BufferGeometry,
  CanvasTexture,
  Color,
  DataTexture,
  FloatType,
  Mesh,
  MeshBasicMaterial,
  type MeshPhysicalMaterial,
  NearestFilter,
  RedFormat,
  type Texture,
  UnsignedByteType,
  Vector2,
  Vector4,
} from "three"
import { look, type Shader, swapped } from "../light/look.js"
import { shade } from "../photo/skins.js"
import { type Box, edging } from "./pieces.js"
import type { Moved } from "./verbs.js"

const across = 64
export const parts = 6

type Placed = {
  readonly base: number
  readonly rise: number
  readonly angle?: number
  readonly pivot?: readonly [number, number]
  readonly along?: number
  readonly over?: number
  readonly box?: Box
  readonly moved?: Moved
  readonly turned?: boolean
}

export function stateOf(count: number) {
  const rows = Math.max(1, Math.ceil(count / across))
  const data = new Float32Array(across * rows * parts * 4)
  const texture = new DataTexture(data, across, rows * parts, undefined, FloatType)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  return {
    texture,
    rows,
    put(
      index: number,
      { base, rise, angle = 0, pivot = [0, 0], along = 0, over = 0, box, moved, turned = false }: Placed,
    ) {
      const at = index * 4
      const row = across * rows * 4
      data.set([base, rise, angle, along], at)
      data.set([pivot[0], pivot[1], over, moved?.yaw ?? 0], at + row)
      if (moved === undefined || box === undefined) {
        for (let part = 2; part < parts; part++) data.fill(0, at + row * part, at + row * part + 4)
        return
      }
      data.set([...moved.shift, moved.lift, turned ? 2 : 1], at + row * 2)
      data.set([box.x, box.y, box.width, box.height], at + row * 3)
      data.set([...moved.curl, ...moved.tips], at + row * 4)
      data.set([moved.slide, moved.tip, 0, 0], at + row * 5)
    },
    done() {
      texture.needsUpdate = true
    },
  }
}
type State = ReturnType<typeof stateOf>

export function sharedOf() {
  return {
    swell: { value: new Vector4(0, 0, -1e6, 0) },
    button: { value: new Vector2() },
    band: { value: 1 },
    plain: { value: 0 },
    whole: { value: 0 },
    home: { value: 1 },
  }
}
export type Shared = ReturnType<typeof sharedOf>

const awayFrom = `uniform vec4 swell; uniform vec2 button;
  float away(vec2 at) { return length(max(abs(at - swell.xy) - button, 0.)); }`
const swelling = `${awayFrom} uniform float band;
  float swollen(vec2 at) { float far = (away(at) - swell.z) / band; return swell.w * exp(-far * far); }`

const placing = `attribute vec2 pick; attribute float piece; uniform highp sampler2D state; uniform float rows;
  varying vec2 vPick; varying vec2 vPlace; flat varying float vPiece;
  ${swelling}
  vec4 stateAt(float part) { return texelFetch(state, ivec2(int(mod(piece, ${across.toFixed(1)})), int(floor(piece / ${across.toFixed(1)}) + part * rows)), 0); }
  mat2 turning(float by) { return mat2(cos(by), sin(by), -sin(by), cos(by)); }`

const turnedNormal = `#include <beginnormal_vertex>
  { vec4 first = stateAt(0.); float rise = max(first.y, 1e-3);
    objectNormal = normalize(vec3(objectNormal.x * rise, objectNormal.y, objectNormal.z * rise));
    if (first.w < .5) objectNormal.xy = turning(first.z) * objectNormal.xy;
    else objectNormal.zy = turning(first.z) * objectNormal.zy; }`

const placed = `#include <begin_vertex>
  { vec4 first = stateAt(0.), second = stateAt(1.);
    vPick = pick; vPiece = piece;
    transformed.y = position.y * first.y + second.z;
    vec2 middle = transformed.xz;
    vPlace = middle;
    if (first.z != 0.) {
      if (first.w < .5) { vec2 off = turning(first.z) * vec2(transformed.x - second.x, transformed.y); transformed.x = second.x + off.x; transformed.y = off.y; }
      else { vec2 off = turning(first.z) * vec2(transformed.z - second.y, transformed.y); transformed.z = second.y + off.x; transformed.y = off.y; }
      middle = second.xy;
    }
    vec4 third = stateAt(2.);
    if (third.w > .5) {
      bool turned = third.w > 1.5;
      if (turned) { transformed.xz = transformed.zx; middle = middle.yx; }
      vec4 item = stateAt(3.), curls = stateAt(4.), slid = stateAt(5.);
      vec2 where = (middle - item.xy) / max(item.zw, vec2(1.));
      vec2 opened = smoothstep(vec2(0.), vec2(.3), curls.zw - where.x);
      vec2 near = exp(-vec2(max(where.y, 0.), max(1. - where.y, 0.)) * 2.6);
      transformed.y += dot(curls.xy * opened, near) + third.z;
      float turn = second.w;
      vec2 off = turning(turn) * (transformed.xz - second.xy);
      transformed.xz = mix(transformed.xz, second.xy + off, step(1e-5, abs(turn))) + third.xy;
      transformed.z += slid.x * smoothstep(0., .3, slid.y - where.x);
      if (turned) transformed.xz = transformed.zx;
      middle = transformed.xz;
    }
    transformed.y += first.x + swollen(middle);
    if (first.y <= 0.) transformed = vec3(0., -1e4, 0.); }`

const cut = "if ((away(vPlace) - swell.z) * side < 0.) discard;\n#include <map_fragment>"

const flatten = `#include <opaque_fragment>`
const undone = `{ float lit = dot(outgoingLight, vec3(.2126, .7152, .0722)) / max(dot(plainly, vec3(.2126, .7152, .0722)), .004);
    float sunny = smoothstep(.3, .95, lit);
    vec3 paper = outgoingLight * mix(vec3(.6, .7, .9), vec3(.97, .925, .84), sunny);
    vec3 held = min(plainly, vec3(.9965));
    vec3 over = max(held - .9, vec3(0.));
    outgoingLight = mix(paper, min(held, vec3(.9)) - .1 * log(1. - over / .1), plain); }
  ${flatten}`

export function surroundSkin({ picture }: Sheet, times: number, plain: Color | null): MeshBasicMaterial {
  const skin = new MeshBasicMaterial({
    map: plain === null ? picture : null,
    color: plain ?? 0xffffff,
    transparent: true,
  })
  skin.customProgramCacheKey = () => `screen-surround ${times} ${plain === null}`
  skin.onBeforeCompile = (shader) => {
    if (plain === null)
      shader.vertexShader = swapped(
        shader.vertexShader,
        "#include <uv_vertex>",
        `#include <uv_vertex>\nvMapUv = (vMapUv - .5) * ${times.toFixed(1)} + .5;`,
      )
    shader.fragmentShader = swapped(
      shader.fragmentShader,
      flatten,
      undone.replaceAll("plainly", "diffuseColor.rgb").replace(", plain);", ", 1.);"),
    )
  }
  return skin
}

const lying = `float lies(float level) { return max(1. - step(.002, level), home * (1. - step(.002, abs(level - ${edging}. / 255.)))); }`

const grained = `float speck(vec2 at) { return fract(sin(dot(at, vec2(127.1, 311.7))) * 43758.5); }
  float mottled(vec2 p) { float g = 0., w = .5;
    for (int i = 0; i < 4; i++) { vec2 c = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      g += w * (mix(mix(speck(c), speck(c + vec2(1., 0.)), f.x), mix(speck(c + vec2(0., 1.)), speck(c + 1.), f.x), f.y) - .5);
      w *= .5; p = p * 2.3 + 7.; }
    return g; }`

export type Sheet = {
  readonly picture: Texture
  readonly faces: Texture
  readonly size: Vector2
  readonly free: () => void
}

export function sheetOf(canvas: OffscreenCanvas, faces: Uint8Array, width: number, height: number): Sheet {
  const picture = new CanvasTexture(canvas)
  picture.colorSpace = "srgb"
  picture.anisotropy = 8
  const levels = new DataTexture(new Uint8Array(faces), width, height, RedFormat, UnsignedByteType)
  levels.minFilter = NearestFilter
  levels.magFilter = NearestFilter
  levels.unpackAlignment = 1
  levels.needsUpdate = true
  return {
    picture,
    faces: levels,
    size: new Vector2(width, height),
    free() {
      picture.dispose()
      levels.dispose()
    },
  }
}

const gloss = { roughness: 0.62, specularIntensity: 0.35 }
type Skinned = { readonly skin: MeshPhysicalMaterial; readonly shade: ReturnType<typeof shade> }

export function pieceSkin(sheet: Sheet, colours: Texture, state: State, side: 1 | -1, shared: Shared): Skinned {
  const place = (shader: Shader) => {
    Object.assign(shader.uniforms, { state: { value: state.texture }, rows: { value: state.rows } })
    Object.assign(shader.uniforms, shared, { side: { value: side } })
    shader.fragmentShader = `${awayFrom} uniform float side; varying vec2 vPlace;\n${swapped(shader.fragmentShader, "#include <map_fragment>", cut)}`
    shader.vertexShader = `${placing}\n${swapped(shader.vertexShader, "#include <begin_vertex>", placed)}`
  }
  const skin = look({
    key: "screen-piece",
    ...gloss,
    extend(shader) {
      place(shader)
      Object.assign(shader.uniforms, {
        picture: { value: sheet.picture },
        faces: { value: sheet.faces },
        colours: { value: colours },
        size: { value: sheet.size },
      })
      shader.vertexShader = swapped(shader.vertexShader, "#include <beginnormal_vertex>", turnedNormal)
      const painted = swapped(
        shader.fragmentShader,
        "#include <color_fragment>",
        `vec4 own = texelFetch(colours, ivec2(int(mod(vPiece + .5, ${across.toFixed(1)})), int(floor((vPiece + .5) / ${across.toFixed(1)}))), 0);
        vec2 at = (vPick + size * .5) / size;
        float level = texture2D(faces, at).r * 255.;
        vec3 plainly = own.a < .5 || abs(level - own.a) < .5 || (home > .5 && abs(level - ${edging}.) < .5) ? texture2D(picture, vec2(at.x, 1. - at.y)).rgb : own.rgb;
        diffuseColor.rgb = plainly * (1. + .05 * (1. - plain) * mottled(vPick * .06));`,
      )
      shader.fragmentShader = `uniform sampler2D picture, faces, colours; uniform vec2 size; uniform float plain, home;
        varying vec2 vPick; flat varying float vPiece;
        ${grained}\n${swapped(painted, flatten, undone)}`
    },
  })
  return { skin, shade: shade(place, "screen-piece") }
}

export type Sides = { readonly before: Sheet; readonly after: Sheet; readonly grounds: readonly [Color, Color] }

export function pageSkin({ before, after, grounds }: Sides, shared: Shared): Skinned {
  const place = (shader: Shader) => {
    Object.assign(shader.uniforms, shared)
    shader.vertexShader = `varying vec2 vPlace;\n${swelling}\n${swapped(shader.vertexShader, "#include <begin_vertex>", "#include <begin_vertex>\nvPlace = position.xz; transformed.y += swollen(position.xz);")}`
  }
  const skin = look({
    key: "screen-page",
    ...gloss,
    extend(shader) {
      place(shader)
      Object.assign(shader.uniforms, {
        first: { value: before.picture },
        second: { value: after.picture },
        firstFaces: { value: before.faces },
        secondFaces: { value: after.faces },
        size: { value: after.size },
        firstSize: { value: before.size },
        firstGround: { value: grounds[0] },
        secondGround: { value: grounds[1] },
      })
      shader.vertexShader = swapped(
        shader.vertexShader,
        "#include <beginnormal_vertex>",
        `#include <beginnormal_vertex>
        { float e = band * .02; vec2 at = position.xz;
          objectNormal = normalize(vec3(swollen(at - vec2(e, 0.)) - swollen(at + vec2(e, 0.)), 2. * e, swollen(at - vec2(0., e)) - swollen(at + vec2(0., e)))); }`,
      )
      const painted = swapped(
        shader.fragmentShader,
        "#include <color_fragment>",
        `vec2 at = (vPlace + size * .5) / size, was = vec2(at.x, (vPlace.y + size.y * .5) / firstSize.y);
        float passed = step(away(vPlace), swell.z);
        vec3 old = was.y < 1. && max(whole, lies(texture2D(firstFaces, was).r)) > .5 ? texture2D(first, vec2(was.x, 1. - was.y), -.8 * whole).rgb : firstGround;
        vec3 fresh = max(whole, lies(texture2D(secondFaces, at).r)) > .5 ? texture2D(second, vec2(at.x, 1. - at.y), -.8 * whole).rgb : secondGround;
        vec3 plainly = mix(old, fresh, passed);
        diffuseColor.rgb = plainly * (1. + .05 * (1. - plain) * mottled(vPlace * .06));`,
      )
      shader.fragmentShader = `uniform sampler2D first, second, firstFaces, secondFaces; uniform vec2 size, firstSize; uniform vec3 firstGround, secondGround;
        ${awayFrom} uniform float plain, whole, home; varying vec2 vPlace;
        ${lying}
        ${grained}\n${swapped(painted, flatten, undone)}`
    },
  })
  return { skin, shade: shade(place, "screen-page") }
}

export function meshOf(geometry: BufferGeometry, { skin, shade: shadow }: Skinned): Mesh<BufferGeometry> {
  const mesh = new Mesh<BufferGeometry>(geometry, skin)
  mesh.customDepthMaterial = shadow
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  return mesh
}

export function coloursOf(own: readonly (readonly [colour: number | null, level: number])[]): DataTexture {
  const rows = Math.max(1, Math.ceil(own.length / across))
  const data = new Float32Array(across * rows * 4)
  const colour = new Color()
  for (const [at, [flat, level]] of own.entries()) {
    if (flat === null) continue
    colour.setHex(flat)
    data.set([colour.r, colour.g, colour.b, level], at * 4)
  }
  const texture = new DataTexture(data, across, rows, undefined, FloatType)
  texture.minFilter = NearestFilter
  texture.magFilter = NearestFilter
  texture.needsUpdate = true
  return texture
}
