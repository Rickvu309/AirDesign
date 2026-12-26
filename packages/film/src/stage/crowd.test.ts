import { BoxGeometry, Matrix4, MeshBasicMaterial, Vector3 } from "three"
import { expect, it } from "vitest"
import { crowdOf, startsAgain } from "./crowd.js"

it("glides a copy between the ends of the shutter, and never drags one that starts again across the picture", () => {
  const [skin, shade] = [new MeshBasicMaterial(), new MeshBasicMaterial()]
  const crowd = crowdOf(new BoxGeometry(), skin, shade, 8, startsAgain)
  const put = (heights: readonly number[], when: "open" | "close") => {
    crowd.begin()
    for (const height of heights) crowd.put(new Matrix4().makeTranslation(0, height, 0), -1, 1)
    crowd.end({ when })
  }
  put([1, -5.4], "open")
  put([0.6, 5.4], "close")
  const heightsAt = (share: number) => {
    crowd.between(share)
    return [0, 1].map((index) => {
      const place = new Matrix4()
      crowd.mesh.getMatrixAt(index, place)
      return new Vector3().setFromMatrixPosition(place).y
    })
  }
  const [early, late] = [heightsAt(0.25), heightsAt(0.75)]
  expect(early[0]).toBeCloseTo(0.9)
  expect(late[0]).toBeCloseTo(0.7)
  expect([early[1], late[1]].map((height) => Math.round(height! * 10))).toEqual([-54, 54])
  crowd.free()
})
