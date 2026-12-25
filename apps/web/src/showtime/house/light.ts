import { Color, DoubleSide, ShaderMaterial, Vector3, type IUniform, type ShaderMaterialParameters } from "three"
import { lightShader } from "./light-art"

export type Lamps = ReturnType<typeof createLamps>
export type Paint = (
  vertexShader: string,
  fragmentShader: string,
  uniforms?: Record<string, IUniform>,
  more?: ShaderMaterialParameters,
) => ShaderMaterial

const dark = () => ({ value: new Color(0, 0, 0) })
const place = (x: number, y: number, z: number) => ({ value: new Vector3(x, y, z) })

export const createLamps = () => ({
  uTime: { value: 0 },
  uKeyPos: place(0, 9, 7),
  uKeyAim: place(0, 3, 0),
  uKey: dark(),
  uCone: { value: 0.16 },
  uScreenPos: place(0, 2.6, -1.6),
  uScreen: dark(),
  uScreenW: { value: 2.4 },
  uBack: dark(),
  uStarPos: place(0, 1, 0),
  uStar: dark(),
  uSignPos: place(0, 5, -1),
  uSign: dark(),
})

export const painter =
  (lamps: Lamps): Paint =>
  (vertexShader, fragmentShader, uniforms = {}, more = {}) =>
    new ShaderMaterial({
      vertexShader: lightShader + vertexShader,
      fragmentShader: lightShader + fragmentShader,
      uniforms: { ...lamps, ...uniforms },
      side: DoubleSide,
      ...more,
    })
