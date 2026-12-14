import { type Camera, type Point, viewOf } from "./camera.js"

export function studioFrame(camera: Camera) {
  const { sinA, cosA, sinE, cosE } = viewOf(camera)
  return {
    screen: ([x, y, z]: Point): Point => {
      const out = x * cosA + y * sinA
      return [y * cosA - x * sinA, out * sinE - z * cosE, out * cosE + z * sinE]
    },
    world: ([x, y, z]: Point): Point => [
      -sinA * x + cosA * sinE * y + cosA * cosE * z,
      cosA * x + sinA * sinE * y + sinA * cosE * z,
      -cosE * y + sinE * z,
    ],
  }
}
