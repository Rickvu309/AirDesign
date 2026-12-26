import * as doom from "@airdesign/doom"

type Rooms = ReadonlyMap<string, doom.PixelSize>

export function pictureRooms(fold: doom.Doom, slides: readonly doom.NodeId[], scale: number): Rooms {
  const rooms = new Map<string, doom.PixelSize>()
  const reshaped = new Set<string>()
  const { size } = doom.deckOf(fold)
  for (const id of slides.flatMap((slide) => [slide, ...doom.descendantsOf(fold, slide).map((node) => node.id)])) {
    const node = fold.nodes.get(id)
    const { w, h } = slides.includes(id) ? size : (doom.propOf(node, "box") ?? { w: 0, h: 0 })
    for (const paint of doom.propOf(node, "fills") ?? []) {
      if (paint.kind !== "image") continue
      if (paint.fit === "tile" || paint.filters !== undefined) reshaped.add(paint.asset)
      const { width, height } = rooms.get(paint.asset) ?? { width: Infinity, height: Infinity }
      const room = { width: Math.floor(Math.min(width, w * scale)), height: Math.floor(Math.min(height, h * scale)) }
      rooms.set(paint.asset, room)
    }
  }
  for (const asset of reshaped) rooms.delete(asset)
  return rooms
}
