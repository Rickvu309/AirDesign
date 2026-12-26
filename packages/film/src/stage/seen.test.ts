import { Matrix4, PerspectiveCamera, Vector3 } from "three"
import { expect, it } from "vitest"
import { letterSeen, seenBy } from "./seen.js"

const camera = new PerspectiveCamera(90, 1, 0.1, 100)
camera.updateMatrixWorld()
const box = { min: new Vector3(-0.5, 0, 0), max: new Vector3(0.5, 0.5, 0) }

it("tells where a thing stands in the picture, in parts of it from the top left", () => {
  const seen = seenBy(camera)
  seen.hold(box, new Matrix4().makeTranslation(0, 0, -1))
  const { x, y, width, height } = seen.box()!
  for (const [found, wanted] of [
    [x, 0.25],
    [y, 0.25],
    [width, 0.5],
    [height, 0.25],
  ])
    expect(found).toBeCloseTo(wanted!)
})

it("leaves out what stands behind the camera", () => {
  expect(letterSeen(camera, "A", box, new Matrix4().makeTranslation(0, 0, 3))).toEqual([])
})
