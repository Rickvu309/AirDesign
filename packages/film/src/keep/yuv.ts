import { NearestFilter, WebGLRenderTarget } from "three"
import type { Show } from "../light/show.js"
import { bytesIn, glanceShader, gridFor } from "./glance.js"

const shader = (width: number, height: number) => `uniform sampler2D picture; out vec4 packed;
  const int W = ${width}, H = ${height};
  const vec3 weight = vec3(.2126, .7152, .0722);
  vec3 at(int x, int y) { return texelFetch(picture, ivec2(clamp(x, 0, W - 1), H - 1 - clamp(y, 0, H - 1)), 0).rgb; }
  float luma(vec3 c) { return (16. + 219. * dot(c, weight)) / 255.; }
  vec2 chroma(int x, int y) {
    vec3 c = (at(x * 2 - 1, y * 2) + 2. * at(x * 2, y * 2) + at(x * 2 + 1, y * 2)
      + at(x * 2 - 1, y * 2 + 1) + 2. * at(x * 2, y * 2 + 1) + at(x * 2 + 1, y * 2 + 1)) / 8.;
    float l = dot(c, weight);
    return (128. + 224. * vec2((c.b - l) / 1.8556, (c.r - l) / 1.5748)) / 255.;
  }
  ${glanceShader(gridFor(width, height))}
  void main() {
    ivec2 p = ivec2(gl_FragCoord.xy); int x = p.x * 4;
    if (p.y >= H * 3 / 2) {
      int cell = ((p.y - H * 3 / 2) * W / 4 + p.x) * 2;
      packed = cell < cells.x * cells.y ? vec4(glance(cell), glance(cell + 1)) : vec4(0.);
      return;
    }
    if (p.y < H) { packed = vec4(luma(at(x, p.y)), luma(at(x + 1, p.y)), luma(at(x + 2, p.y)), luma(at(x + 3, p.y))); return; }
    int i = (p.y - H) * W + x, n = W * H / 4, plane = i < n ? 0 : 1; i -= plane * n;
    int w = W / 2; float v[4];
    for (int j = 0; j < 4; j++) { vec2 c = chroma((i + j) % w, (i + j) / w); v[j] = plane == 0 ? c.x : c.y; }
    packed = vec4(v[0], v[1], v[2], v[3]);
  }`

export type Picture = { readonly frame: VideoFrame; readonly glance: Uint8Array<ArrayBuffer> }
export type Taken = {
  readonly done: () => boolean
  readonly picture: (timestamp: number, duration: number) => Picture
}

export function yuvOf({ renderer, draw }: Pick<Show, "renderer" | "draw">, width: number, height: number) {
  const gl = renderer.getContext() as WebGL2RenderingContext
  const bytes = (width * height * 3) / 2
  const glanced = bytesIn(gridFor(width, height))
  const rows = (height * 3) / 2 + Math.ceil(glanced / width)
  const exact = { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter } as const
  const picture = new WebGLRenderTarget(width, height, exact)
  const packed = new WebGLRenderTarget(width / 4, rows, exact)
  const pack = draw.texels(shader(width, height), { picture: picture.texture })
  const spare: WebGLBuffer[] = []

  function take(): Taken {
    pack.run(packed)
    const buffer = spare.pop() ?? gl.createBuffer()
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    if (gl.getBufferParameter(gl.PIXEL_PACK_BUFFER, gl.BUFFER_SIZE) === 0)
      gl.bufferData(gl.PIXEL_PACK_BUFFER, rows * width, gl.STREAM_READ)
    gl.readPixels(0, 0, width / 4, rows, gl.RGBA, gl.UNSIGNED_BYTE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    return {
      done: () => fence === null || gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED,
      picture(timestamp, duration) {
        gl.deleteSync(fence)
        const data = new Uint8Array(bytes)
        const glance = new Uint8Array(glanced)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data)
        gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, bytes, glance)
        gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
        spare.push(buffer)
        const frame = new VideoFrame(data, {
          format: "I420",
          codedWidth: width,
          codedHeight: height,
          timestamp,
          duration,
          colorSpace: { primaries: "bt709", transfer: "iec61966-2-1", matrix: "bt709", fullRange: false },
        })
        return { frame, glance }
      },
    }
  }

  return {
    picture,
    take,
    free() {
      picture.dispose()
      packed.dispose()
      for (const buffer of spare) gl.deleteBuffer(buffer)
    },
  }
}
