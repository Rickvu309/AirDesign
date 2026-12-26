export function groupedBy<Each, Name>(all: Iterable<Each>, nameOf: (each: Each) => Name): ReadonlyMap<Name, Each[]> {
  const groups = new Map<Name, Each[]>()
  for (const each of all) {
    const name = nameOf(each)
    const held = groups.get(name)
    if (held === undefined) groups.set(name, [each])
    else held.push(each)
  }
  return groups
}
