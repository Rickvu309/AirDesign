import { Color, Group, type SpotLight, Vector3 } from "three"
import { describe, expect, it } from "vitest"
import { type Lamp, rigLamps } from "./rig.js"

const lamp = (near: number, far: number): Lamp => ({
  at: new Vector3(0, 4, 0),
  toward: new Vector3(),
  wide: 0,
  power: 1,
  color: new Color("white"),
  degrees: 20,
  soft: 0,
  near,
  far,
  bias: 0,
})

describe("the lamps a scene brings", () => {
  it("throw the shadows of the scene that hangs them, whatever scene had them before", () => {
    const scene = new Group()
    const spots = rigLamps()
    const shadowOf = (hung: Lamp) => {
      spots.hang(scene, [hung], 0, [0, 0], 1024)
      const light = scene.children.find((child): child is SpotLight => "shadow" in child)!
      light.shadow.updateMatrices(light)
      return light.shadow.camera.projectionMatrix.toArray()
    }
    const first = shadowOf(lamp(1, 7))
    const other = shadowOf(lamp(0.1, 15))
    expect(other).not.toEqual(first)
    expect(shadowOf(lamp(1, 7))).toEqual(first)
  })
})
