import { BufferAttribute, BufferGeometry, type Color, Mesh, ShaderMaterial, type Vector3 } from "three"
import { fract } from "../pose/numbers.js"

const puffs = 260
const lasting = 4.2

export type Dust = { readonly thing: Mesh; readonly at: (since: number) => void; readonly free: () => void }

function cloud(): BufferGeometry {
  const corners = new Float32Array(puffs * 4 * 3)
  const own = new Float32Array(puffs * 4 * 4)
  const faces: number[] = []
  for (let puff = 0; puff < puffs; puff++) {
    const seeds = [0.7548776662466927, 0.5698402909980532, 0.8191725133961645, 0.6710436067037893].map((root) =>
      fract((puff + 1) * root),
    )
    for (let corner = 0; corner < 4; corner++) {
      corners.set([(corner % 2) * 2 - 1, (corner >> 1) * 2 - 1, 0], (puff * 4 + corner) * 3)
      own.set(seeds, (puff * 4 + corner) * 4)
    }
    const first = puff * 4
    faces.push(first, first + 1, first + 2, first + 2, first + 1, first + 3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute("position", new BufferAttribute(corners, 3))
  geometry.setAttribute("own", new BufferAttribute(own, 4))
  geometry.setIndex(faces)
  return geometry
}

const moves = `attribute vec4 own; uniform float since, metre, wide; uniform vec3 spot; varying vec2 vAt; varying float vSolid, vSeed;
void main() {
  float quick = .35 + own.y * own.y * 1.5, gone = 1. - exp(-since * (1.5 + own.z));
  float away = wide * (.75 + .25 * own.w) + metre * quick * 5.5 * gone, turn = own.x * 6.2832;
  vec3 at = spot + vec3(cos(turn) * away, metre * (.12 + own.w * (.25 + .8 * gone) + .16 * since * own.z), sin(turn) * away);
  float size = metre * (.25 + own.z * .4) * (.4 + 1.9 * gone);
  vec4 seen = viewMatrix * vec4(at, 1.);
  seen.xy += position.xy * size;
  vAt = position.xy; vSeed = own.x * 40. + own.z * 9.;
  vSolid = smoothstep(0., .07, since) * exp(-since * (1. + own.w * .9)) * (1. - smoothstep(3., ${lasting.toFixed(1)}, since));
  gl_Position = projectionMatrix * seen;
}`

const looks = `uniform vec3 colour; varying vec2 vAt; varying float vSolid, vSeed;
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float cloudy(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x), mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y); }
void main() {
  float thick = cloudy(vAt * 1.6 + vSeed) * .6 + cloudy(vAt * 3.7 + vSeed) * .4;
  float round = smoothstep(1., .1, length(vAt) + (thick - .5) * .7);
  gl_FragColor = vec4(colour * (.9 + .25 * vAt.y), round * thick * vSolid * .22);
}`

export function dustOf(spot: Vector3, wide: number, metre: number, colour: Color): Dust {
  const uniforms = {
    since: { value: -1 },
    metre: { value: metre },
    wide: { value: wide },
    spot: { value: spot },
    colour: { value: colour },
  }
  const thing = new Mesh(
    cloud(),
    new ShaderMaterial({ uniforms, vertexShader: moves, fragmentShader: looks, transparent: true, depthWrite: false }),
  )
  thing.frustumCulled = false
  thing.visible = false
  return {
    thing,
    at(since) {
      thing.visible = since > 0 && since < lasting
      uniforms.since.value = since
    },
    free() {
      thing.geometry.dispose()
      thing.material.dispose()
    },
  }
}
