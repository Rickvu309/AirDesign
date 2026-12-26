import {
  BufferGeometry,
  type Color,
  IcosahedronGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  type Texture,
  Vector2,
  Vector3,
} from "three"

export const side = new Vector3(-0.45, 0.5, 0.74).normalize()
const wall = { wide: 260, high: 160, far: -44 }

const liquid = `uniform vec3 deep, mid, pale;
vec3 liquid(vec3 d) {
  vec3 c = mix(deep, mid, smoothstep(-.85, .1, d.y));
  c = mix(c, pale, smoothstep(0., .95, d.y));
  vec3 w = normalize(vec3(-.42, .72, .55)), a = normalize(cross(w, vec3(0., 1., 0.))), b = cross(a, w);
  float k = dot(d, w);
  vec2 q = vec2(dot(d, a), dot(d, b)) / max(k, .001);
  float box = step(0., k) * smoothstep(.36, .3, abs(q.x)) * smoothstep(.36, .3, abs(q.y));
  return c + box * (1. - .8 * smoothstep(.03, .015, abs(q.x))) * 5.;
}`

const field = `uniform vec2 spread;
vec3 field(vec2 u) {
  vec2 q = u / spread;
  float y = q.y * .8 - q.x * .25;
  vec3 c = mix(deep, mid, smoothstep(-1., .15, y));
  c = mix(c, pale, smoothstep(-.1, 1.1, y) * .9);
  float d = length((q - vec2(-.35, .7)) * vec2(1., .8));
  return c + pale * .5 * exp(-d * d * 2.4);
}`

const bubbleVertex = `uniform float unit;
varying vec3 vP, vC;
varying float vR;
void main() {
  vR = length(instanceMatrix[0].xyz);
  vC = instanceMatrix[3].xyz;
  vec4 local = instanceMatrix * vec4(position, 1.);
  vP = local.xyz;
  gl_Position = projectionMatrix * modelViewMatrix * local;
}`

const bubbleFragment = `${liquid}
uniform sampler2D back;
uniform mat4 cam;
uniform float unit;
varying vec3 vP, vC;
varying float vR;
vec3 behind(vec3 p, vec3 d) {
  float t = d.z < -.05 ? (-9. - p.z) / d.z : 60.;
  if (p.z < -8.) t = (-40. - p.z) / min(d.z, -.05);
  vec4 h = cam * vec4((p + d * max(t, 0.)) * unit, 1.);
  vec2 u = h.xy / h.w * .5 + .5;
  float inside = smoothstep(0., .04, min(min(u.x, 1. - u.x), min(u.y, 1. - u.y))) * step(d.z, -.05) * step(0., h.w);
  return mix(min(liquid(d), pale * 1.2), texture2D(back, u).rgb, inside);
}
void main() {
  vec3 N = normalize(vP - vC), I = normalize(vP - cameraPosition / unit);
  float ci = dot(-I, N), n = 1.38, s2 = n * n * (1. - ci * ci);
  vec3 R = reflect(I, N), c;
  if (s2 >= 1.) c = liquid(R) * .97;
  else {
    vec3 t = refract(I, N, n), p2 = vP + t * 2. * dot(-t, N) * vR, n2 = normalize(p2 - vC), o = refract(t, -n2, 1. / n);
    float ct = sqrt(1. - s2), a = (n * ci - ct) / (n * ci + ct), b = (n * ct - ci) / (n * ct + ci);
    float F = .5 * (a * a + b * b);
    c = mix(behind(p2, o) * (1. - F), liquid(R), F) + liquid(reflect(t, -n2)) * F * .6;
  }
  float haze = 1. - exp(-max(0., 6. - vP.z) * .028);
  gl_FragColor = vec4(mix(c, mix(deep, mid, .75 + vP.y * .02), haze * .75), 1.);
}`

const dropVertex = `uniform vec3 at, rad;
uniform float unit;
varying vec3 vQ, vP;
void main() {
  vQ = position;
  vP = at + position * rad;
  gl_Position = projectionMatrix * viewMatrix * vec4(vP * unit, 1.);
}`

const dropFragment = `${liquid}
${field}
uniform sampler2D thing;
uniform vec3 at, rad, side;
uniform vec2 aim;
uniform float zoom, hole, unit;
varying vec3 vQ, vP;
vec3 held(vec3 p, vec3 d) {
  vec2 h = p.xy - at.xy + d.xy * 40. / max(-d.z, .08) - aim * 40.;
  vec2 u = h * zoom;
  vec4 k = texture2D(thing, u * .5 + .5);
  float inside = step(abs(u.x), 1.) * step(abs(u.y), 1.) * step(.08, -d.z);
  return mix(field(h * 1.1) * 1.12, k.rgb / max(k.a, .001), k.a * inside);
}
void main() {
  vec3 N = normalize(vQ);
  float edge = acos(clamp(dot(N, side), -1., 1.)) - hole;
  if (edge < 0.) discard;
  vec3 W = normalize(N / rad), I = normalize(vP - cameraPosition / unit), L = normalize(I / rad);
  float ci = max(dot(-L, N), .03), n = 1.5;
  vec3 t = refract(L, N, 1. / n), p2 = N + t * 2. * dot(-t, N), n2 = normalize(p2), o = refract(t, -n2, n);
  float ct = sqrt(1. - (1. - ci * ci) / (n * n)), a = (ci - n * ct) / (ci + n * ct), b = (ct - n * ci) / (ct + n * ci);
  float F = .5 * (a * a + b * b);
  vec3 mirrored = min(liquid(reflect(I, W)), vec3(3.)) * F * mix(1., .45, smoothstep(.6, .85, ci));
  vec3 c = held(at + p2 * rad, normalize(o * rad)) * (1. - F) + mirrored;
  c += .25 * liquid(normalize(reflect(t, -n2) * rad)) * F;
  c = mix(c, deep * .9, .55 * smoothstep(.34, 0., ci));
  c += pale * .16 * smoothstep(.5, .1, ci) * smoothstep(-.1, .8, N.y);
  if (hole > 0.) c = mix(c, liquid(normalize(reflect(I, W) + side * .5)) + pale * .3, smoothstep(.16, 0., edge));
  gl_FragColor = vec4(c, 1.);
}`

const wallVertex = `varying vec2 u;
void main() { u = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const wallFragment = `${liquid}
${field}
varying vec2 u;
void main() { gl_FragColor = vec4(field(u), 1.); }`

type Liquid = { readonly deep: Color; readonly mid: Color; readonly pale: Color }

export function glassOf({ deep, mid, pale }: Liquid, spread: Vector2, unit: number, many: readonly [number, number]) {
  const uniforms = {
    deep: { value: deep },
    mid: { value: mid },
    pale: { value: pale },
    spread: { value: spread },
    unit: { value: unit },
    back: { value: null as Texture | null },
    thing: { value: null as Texture | null },
    cam: { value: new Matrix4() },
    at: { value: new Vector3() },
    rad: { value: new Vector3(1, 1, 1) },
    zoom: { value: 1 },
    hole: { value: -1 },
    side: { value: side },
    aim: { value: new Vector2() },
  }
  const shaded = (vertexShader: string, fragmentShader: string) =>
    new ShaderMaterial({ uniforms, vertexShader, fragmentShader })
  const far = new Mesh<BufferGeometry, ShaderMaterial>(
    new PlaneGeometry(wall.wide, wall.high),
    shaded(wallVertex, wallFragment),
  )
  far.position.z = wall.far
  const drop = new Mesh<BufferGeometry, ShaderMaterial>(
    new SphereGeometry(1, 128, 96),
    shaded(dropVertex, dropFragment),
  )
  const film = shaded(bubbleVertex, bubbleFragment)
  const ball = (fine: number, count: number) => new InstancedMesh(new IcosahedronGeometry(1, fine), film, count)
  const [large, small] = [ball(7, many[0]), ball(3, many[1])]
  const all = [far, drop, large, small]
  for (const mesh of all) mesh.frustumCulled = false
  return {
    uniforms,
    far,
    drop,
    balls: [large, small] as const,
    free() {
      for (const mesh of all) mesh.geometry.dispose()
      for (const mesh of [large, small]) mesh.dispose()
      for (const { material } of [far, drop]) material.dispose()
      film.dispose()
    },
  }
}
