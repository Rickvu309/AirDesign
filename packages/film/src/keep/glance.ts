export type Grid = { readonly wide: number; readonly high: number }

const longest = 64

export function gridFor(width: number, height: number): Grid {
  const cell = Math.max(width, height) / longest
  return { wide: Math.max(1, Math.round(width / cell)), high: Math.max(1, Math.round(height / cell)) }
}

export const bytesIn = ({ wide, high }: Grid): number => wide * high * 2

export const share = Float32Array.from({ length: 256 }, (_, value) => (value / 255) ** 2)

export const glanceShader = ({ wide, high }: Grid): string => `const ivec2 cells = ivec2(${wide}, ${high});
  vec3 lit(vec3 c) { return mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); }
  vec2 glance(int cell) {
    ivec2 all = ivec2(W, H), c = ivec2(cell % cells.x, cell / cells.x);
    ivec2 from = c * all / cells, to = max(from + 1, (c + 1) * all / cells);
    vec3 sum = vec3(0.);
    for (int y = from.y; y < to.y; y++) for (int x = from.x; x < to.x; x++) sum += lit(at(x, y));
    sum /= float((to.x - from.x) * (to.y - from.y));
    float every = sum.r + sum.g + sum.b;
    float red = every > .01 && sum.r >= .8 * every ? 2. * sum.r - every : 0.;
    return sqrt(clamp(vec2(dot(sum, weight), red), 0., 1.));
  }`
