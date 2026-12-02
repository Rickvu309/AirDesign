export type Sample = Readonly<Record<string, unknown>>

export const fixtureVariants: Readonly<Record<string, Readonly<Record<string, Sample>>>> = {
  radar: {
    legend: {
      title: "North and South scored within four points on every measure",
      profiles: [
        ["North", [80, 85, 78, 94, 88, 82]],
        ["South", [76, 81, 74, 90, 84, 78]],
      ],
    },
  },
}
