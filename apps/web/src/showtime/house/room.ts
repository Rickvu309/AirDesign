import {
  HalfFloatType,
  Matrix4,
  PerspectiveCamera,
  PlaneGeometry,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  type WebGLRenderer,
} from "three"
import { boardsFragment, boardsVertex, flatVertex, lipFragment, skyFragment } from "./room-art"
import { addMesh, type House } from "./set"

export function buildRoom({ paint, scene, stage, crowd }: House) {
  const sky = addMesh(new PlaneGeometry(40, 16), paint(flatVertex, skyFragment), stage)
  sky.position.set(0, 5, -8)
  const mirror = new WebGLRenderTarget(4, 4, { type: HalfFloatType })
  const under = new PerspectiveCamera()
  under.matrixAutoUpdate = false
  under.matrixWorldAutoUpdate = false
  const flip = new Matrix4().makeScale(1, -1, 1)
  const floor = {
    t: { value: mirror.texture },
    px: { value: new Vector2() },
    foot: { value: new Vector4(0, 0, 0.5, 0) },
    foot2: { value: new Vector4(0, 0, 1, 0) },
  }
  const boards = addMesh(new PlaneGeometry(40, 9.2), paint(boardsVertex, boardsFragment, floor), scene)
  boards.rotation.x = -Math.PI / 2
  boards.position.set(0, 0, -3.5)
  const lip = addMesh(new PlaneGeometry(40, 1.6), paint(flatVertex, lipFragment), scene)
  lip.position.set(0, -0.8, 1.1)
  return {
    airaShadow: floor.foot.value,
    screenShadow: floor.foot2.value,
    size(w: number, h: number) {
      mirror.setSize(w >> 1, h >> 1)
      floor.px.value.set(2 / w, 2 / h)
    },
    reflect(renderer: WebGLRenderer, camera: PerspectiveCamera) {
      crowd.visible = boards.visible = lip.visible = false
      under.projectionMatrix.copy(camera.projectionMatrix)
      under.projectionMatrixInverse.copy(camera.projectionMatrixInverse)
      under.matrixWorldInverse.multiplyMatrices(camera.matrixWorldInverse, flip)
      under.matrixWorld.copy(under.matrixWorldInverse).invert()
      renderer.setRenderTarget(mirror)
      renderer.clear()
      renderer.render(scene, under)
      crowd.visible = boards.visible = lip.visible = true
    },
    end: () => mirror.dispose(),
  }
}
