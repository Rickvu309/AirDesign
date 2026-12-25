import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  DataTexture,
  Group,
  LinearMipmapLinearFilter,
  PlaneGeometry,
  type Texture,
} from "three"
import { faceFragment, faceVertex, metalFragment, metalVertex } from "./screens-art"
import { addMesh, type House } from "./set"

export type Picture = HTMLCanvasElement | OffscreenCanvas
export function pictureTexture(picture: Picture): Texture {
  const texture = new CanvasTexture(picture)
  texture.anisotropy = 8
  texture.generateMipmaps = true
  texture.minFilter = LinearMipmapLinearFilter
  return texture
}

export function rollScreens({ paint, stage, screen: { w, h, y } }: House) {
  const blank = new DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1)
  blank.needsUpdate = true
  const metal = paint(metalVertex, metalFragment)
  const screen = (z: number, onWheels: boolean) => {
    const group = new Group()
    const face = {
      a: { value: blank as Texture },
      on: { value: 0 },
      wipe: { value: 1 },
      ink: { value: 0 },
      wob: { value: 0 },
    }
    addMesh(new PlaneGeometry(1, 1, 24, 14), paint(faceVertex, faceFragment, face), group).scale.set(w, h, 1)
    const bar = (size: readonly [number, number, number], at: readonly [number, number, number]) =>
      addMesh(new BoxGeometry(...size), metal, group).position.set(...at)
    bar([w + 0.16, h + 0.16, 0.1], [0, 0, -0.07])
    if (onWheels) {
      const feet = -h / 2 - 0.35
      for (const side of [-1, 1]) {
        const x = side * w * 0.38
        bar([0.07, 0.9, 0.07], [x, feet + 0.05, -0.1])
        bar([0.08, 0.07, 1.1], [x, feet - 0.34, -0.1])
        for (const along of [-0.5, 0.42]) {
          const wheel = addMesh(new CylinderGeometry(0.075, 0.075, 0.05, 16), metal, group)
          wheel.rotation.x = Math.PI / 2
          wheel.position.set(x, feet - 0.43, along - 0.1)
        }
      }
    }
    group.position.set(0, y, z)
    group.visible = false
    stage.add(group)
    return { group, face }
  }
  return { screen, blank }
}
