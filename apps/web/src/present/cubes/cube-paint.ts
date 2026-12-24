import { type Placed, facing } from "@/present/cubes/cube-space"
import { type Swarm, rgb } from "@/present/cubes/cube-motion"

export type CubePainter = {
  readonly canvas: HTMLCanvasElement
  draw(swarm: Swarm, placed: Placed, slide: { readonly w: number; readonly h: number }, shade: number): void
  clear(): void
  lost(): boolean
  end(): void
}

const perCube = 17
const depthReach = 4

const vertex = `#version 300 es
layout(location=0) in vec3 corner;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 across;
layout(location=3) in vec4 place;
layout(location=4) in vec4 turn;
layout(location=5) in vec3 front;
layout(location=6) in vec3 top;
layout(location=7) in vec3 side;
uniform vec4 facing;
uniform vec3 centre;
uniform vec4 lens;
uniform vec2 slide;
uniform float shear;
uniform bool shadow;
out vec3 tone;
out vec2 edge;
vec3 spun(vec4 q, vec3 v) { return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
void main() {
  vec3 at = place.xyz + spun(turn, corner) * place.w;
  if (shadow) { float up = max(at.y, 0.0); at = vec3(at.x + up * shear, 0.0, at.z - up * shear); }
  vec3 seen = spun(facing, at - centre);
  float grow = lens.x / (lens.x - min(seen.z, lens.x * 0.8)) * lens.y;
  vec2 px = vec2(lens.z + seen.x * grow, lens.w - seen.y * grow);
  float depth = shadow ? 0.999 : clamp(-seen.z / (lens.x * ${String(depthReach)}.0), -0.99, 0.99);
  gl_Position = vec4(px.x / slide.x * 2.0 - 1.0, 1.0 - px.y / slide.y * 2.0, depth, 1.0);
  vec3 way = spun(turn, normal);
  vec3 share = way * way;
  tone = front * share.z + (way.y > 0.0 ? top : side) * share.y + side * share.x;
  edge = across;
}`

const fragment = `#version 300 es
precision highp float;
in vec3 tone;
in vec2 edge;
uniform bool shadow;
uniform vec4 ink;
uniform vec4 seam;
uniform float thick;
out vec4 painted;
void main() {
  if (shadow) { painted = vec4(ink.rgb * ink.a, ink.a); return; }
  vec2 off = min(edge, 1.0 - edge) / max(fwidth(edge), vec2(1e-5));
  float line = clamp(thick * 0.5 - min(off.x, off.y) + 0.5, 0.0, 1.0) * min(1.0, thick);
  painted = vec4(mix(tone, seam.rgb, line * seam.a), 1.0);
}`

const faces = [0, 1, 2].flatMap((axis) =>
  [-1, 1].flatMap((way) =>
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ].flatMap(([u, v]) => {
      const corner = [0, 0, 0]
      const normal = [0, 0, 0]
      corner[axis] = way / 2
      normal[axis] = way
      corner[(axis + 1) % 3] = u! - 0.5
      corner[(axis + 2) % 3] = v! - 0.5
      return [...corner, ...normal, u!, v!]
    }),
  ),
)
const corners = 36
const float = 4

function programOf(gl: WebGL2RenderingContext): WebGLProgram | null {
  const program = gl.createProgram()
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)
    if (shader === null) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  return gl.getProgramParameter(program, gl.LINK_STATUS) === true ? program : null
}

function attributes(gl: WebGL2RenderingContext, sizes: readonly number[], first: number, per: number) {
  const stride = sizes.reduce((sum, size) => sum + size, 0) * float
  let offset = 0
  for (const [at, size] of sizes.entries()) {
    gl.enableVertexAttribArray(first + at)
    gl.vertexAttribPointer(first + at, size, gl.FLOAT, false, stride, offset)
    gl.vertexAttribDivisor(first + at, per)
    offset += size * float
  }
}

export function cubePainter(): CubePainter | undefined {
  const canvas = document.createElement("canvas")
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: true })
  const program = gl === null ? null : programOf(gl)
  if (gl === null || program === null) return undefined
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(faces), gl.STATIC_DRAW)
  attributes(gl, [3, 3, 2], 0, 0)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  attributes(gl, [4, 4, 3, 3, 3], 3, 1)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LESS)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
  const uniform = (name: string) => gl.getUniformLocation(program, name)
  const at = {
    facing: uniform("facing"),
    centre: uniform("centre"),
    lens: uniform("lens"),
    slide: uniform("slide"),
    shear: uniform("shear"),
    shadow: uniform("shadow"),
    ink: uniform("ink"),
    seam: uniform("seam"),
    thick: uniform("thick"),
  }
  let data = new Float32Array(0)
  const clear = () => gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
  return {
    canvas,
    clear,
    lost: () => gl.isContextLost(),
    draw: ({ scene, motes }, placed, slide, shade) => {
      const scale = canvas.getBoundingClientRect().width * window.devicePixelRatio
      const [w, h] = [Math.round(scale), Math.round((scale * slide.h) / slide.w)]
      if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h]
      gl.viewport(0, 0, w, h)
      clear()
      if (data.length < motes.length * perCube) data = new Float32Array(motes.length * perCube)
      for (const [index, { pose, tone }] of motes.entries()) {
        data.set(pose.at, index * perCube)
        data[index * perCube + 3] = pose.size
        data.set(pose.turn, index * perCube + 4)
        data.set(tone, index * perCube + 8)
      }
      gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, motes.length * perCube), gl.DYNAMIC_DRAW)
      const { view } = placed
      const { shear, seam, shadow } = scene.sketch
      gl.uniform4f(at.facing, ...facing(view))
      gl.uniform3f(at.centre, ...view.centre)
      gl.uniform4f(at.lens, view.away, view.scale, placed.x + view.dx, placed.y + view.dy)
      gl.uniform2f(at.slide, slide.w, slide.h)
      gl.uniform1f(at.shear, shear)
      gl.uniform4fv(at.ink, [...rgb(shadow.color), (shadow.opacity ?? 1) * shade])
      gl.uniform4fv(at.seam, [...rgb(seam.color), seam.opacity ?? 1])
      gl.uniform1f(at.thick, (seam.weight * w) / slide.w)
      for (const flat of [1, 0]) {
        gl.uniform1i(at.shadow, flat)
        gl.drawArraysInstanced(gl.TRIANGLES, 0, corners, motes.length)
      }
    },
    end: () => {
      gl.getExtension("WEBGL_lose_context")?.loseContext()
      canvas.remove()
    },
  }
}
