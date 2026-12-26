import { NearestFilter, WebGLRenderTarget } from "three"
import type { Show } from "../light/show.js"

const compare = `uniform sampler2D now, before; out vec4 left;
  void main() {
    ivec2 corner = ivec2(gl_FragCoord.xy) * 8; float sum = 0.;
    for (int y = 0; y < 8; y++) for (int x = 0; x < 8; x++) {
      vec3 apart = texelFetch(now, corner + ivec2(x, y), 0).rgb - texelFetch(before, corner + ivec2(x, y), 0).rgb;
      sum += dot(apart, apart);
    }
    left = vec4(sqrt(sum / 192.) * 4., 0., 0., 1.);
  }`

const noise = { apart: 0.03, share: 0.02 }
const steps = { apart: 0.06, share: 0.002 }

export function cleanCheck({ renderer, draw }: Pick<Show, "renderer" | "draw">, width: number, height: number) {
  const exact = { depthBuffer: false, minFilter: NearestFilter, magFilter: NearestFilter } as const
  let now = new WebGLRenderTarget(width, height, exact)
  let before = new WebGLRenderTarget(width, height, exact)
  const across = Math.floor(width / 8)
  const down = Math.floor(height / 8)
  const tiles = new WebGLRenderTarget(across, down, exact)
  const pass = draw.texels(compare, { now: null, before: null })
  const read = new Uint8Array(across * down * 4)
  return {
    next() {
      ;[now, before] = [before, now]
      return now
    },
    look(): { readonly clean: boolean; readonly even: boolean } {
      pass.uniforms.now!.value = now.texture
      pass.uniforms.before!.value = before.texture
      pass.run(tiles)
      renderer.readRenderTargetPixels(tiles, 0, 0, across, down, read)
      const within = ({ apart, share }: typeof noise) => {
        let over = 0
        for (let at = 0; at < read.length; at += 4) if (read[at]! / 255 / 4 >= apart) over++
        return over <= across * down * share
      }
      const even = within(steps)
      return { clean: even && within(noise), even }
    },
    free() {
      for (const target of [now, before, tiles]) target.dispose()
    },
  }
}
