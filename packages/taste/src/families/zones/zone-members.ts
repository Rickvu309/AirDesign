import type { Member } from "./zone-column-room.js"
import type { Zone, Zoned } from "./zone-layout.js"

export function membersOf(
  { within, ranks }: Zoned,
  zones: readonly Zone[],
  layers: readonly string[],
): readonly Member[] {
  const held = (owner: string): readonly Member[] => {
    const members: Member[] = layers.flatMap((name, rank) =>
      (owner === "" ? !within.has(name) : name === owner) ? [{ kind: "layer", name, low: rank, high: rank }] : [],
    )
    for (const { name: rawName, icon } of zones) {
      const name = rawName.trim()
      if (within.get(name) !== owner) continue
      const heldRanks = ranks(name)
      members.push({
        kind: "zone",
        name,
        icon: icon.trim(),
        low: heldRanks[0]!,
        high: heldRanks.at(-1)!,
        children: held(name),
      })
    }
    return members.toSorted((one, two) => one.low - two.low)
  }
  return held("")
}
