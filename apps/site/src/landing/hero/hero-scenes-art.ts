export type SceneName = "sun" | "kick" | "bite" | "couture" | "board"

export const openingColor = "#ffd21f"

export const heroScenes: readonly {
  readonly name: SceneName
  readonly chip: string
  readonly ask: string
  readonly top: string
  readonly onDark?: true
}[] = [
  { name: "sun", chip: "Summer", ask: "Make it feel like summer.", top: openingColor },
  { name: "kick", chip: "Sneakers", ask: "Now for sneakerheads.", top: "#ff2f63" },
  { name: "bite", chip: "Burgers", ask: "Now make it hungry.", top: "#140604", onDark: true },
  { name: "couture", chip: "Couture", ask: "Now make it couture.", top: "#ff8fb8" },
  { name: "board", chip: "The board", ask: "Now for the board.", top: "#ffffff" },
]

export const chartFill = "#dbe9ff"
export const chartLine = "#2d6fcd"
