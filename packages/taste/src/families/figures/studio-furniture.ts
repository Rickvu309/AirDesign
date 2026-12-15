import { cabinets, altar, shelf } from "./furniture-cabinets.js"
import { stair, opening } from "./furniture-openings.js"
import { appliance, bath } from "./furniture-appliances.js"
import { chair, table, curtain, rug, plant, lamp } from "./furniture-living.js"
import { sofa, bed } from "./furniture-soft.js"
import { type Build, type Component, kitOf } from "./furniture-kit.js"
import { rooms } from "./furniture-rooms.js"
import { isRecord } from "./scene-read.js"
import { rotation } from "./studio-pose.js"
import { meshBudget } from "./studio-geometry.js"

const builders: Readonly<Record<string, Build>> = {
  wardrobe: cabinets,
  kitchen: cabinets,
  island: cabinets,
  altar,
  shelf,
  door: opening,
  window: opening,
  stair,
  fridge: appliance,
  washer: appliance,
  oven: appliance,
  basin: bath,
  wc: bath,
  shower: bath,
  sofa,
  armchair: sofa,
  bed,
  chair,
  stool: chair,
  coffeeTable: table,
  diningTable: table,
  curtain,
  rug,
  plant,
  pendant: lamp,
  tableLamp: lamp,
  floorLamp: lamp,
  rooms,
}
export function furniture(shape: unknown): Component[] {
  if (!isRecord(shape) || typeof shape.kind !== "string" || !Object.hasOwn(builders, shape.kind)) return [{ shape }]
  const kit = kitOf(shape)
  builders[shape.kind]!(kit)
  return kit.done()
}

export function localMesh({ at, rotate }: Component, mesh: Float64Array) {
  if (!at) return mesh
  const local = mesh.slice(),
    turn = rotate && rotation(rotate)
  for (let i = 0; i < local.length; i += meshBudget.vertex) {
    if (turn) {
      for (const j of [i, i + meshBudget.nx]) local.set(turn(mesh[j]!, mesh[j + 1]!, mesh[j + 2]!), j)
    }
    for (let j = 0; j < at.length; j++) local[i + j] = local[i + j]! + at[j]!
  }
  return local
}
