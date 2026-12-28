const names = { wide: "Wide", tall: "Upright", square: "Square" } as const
type Shape = keyof typeof names

const lower = (shape: Shape) => names[shape].toLowerCase()
const listed = (shapes: readonly Shape[]) =>
  shapes.map((each, at) => (at === 0 ? names[each] : lower(each))).join(" and ")
const inDownloads = (all: readonly Shape[]) => `${listed(all)} ${all.length === 1 ? "is" : "are"} in your downloads.`

const counted = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine"] as const

const flashing = (count: number) =>
  `${counted[count - 1] ?? String(count)} ${count === 1 ? "moment flashes" : "moments flash"} fast`

type Part = {
  readonly from: string
  readonly to: string
  readonly shots: readonly [number, number]
  readonly shapes: readonly Shape[]
}

export const filmShapeCopy = {
  label: "Format",
  names,
  suffix: lower,
  every: (all: readonly Shape[], shown: Shape) =>
    all.length === 3 ? "All three" : all.includes(shown) ? "Both" : listed(all),
  making: (shape: Shape, at: number, count: number) => `${names[shape]}, ${String(at)} of ${String(count)}`,
  allMade: (count: number) =>
    `${count === 2 ? "Both" : "All three"} videos are in your downloads. If your browser held one back, save it here.`,
  failed: (shape: Shape, saved: readonly Shape[]) =>
    `The ${lower(shape)} video couldn't be made. ${saved.length === 0 ? "" : `${inDownloads(saved)} `}Check your connection or choose a smaller size, then try again.`,
  stopped: (saved: readonly Shape[]) => `Stopped. ${inDownloads(saved)}`,
  flashes: (count: number) => `${flashing(count)}, which can harm people sensitive to light.`,
  flashNote: (count: number) => `${flashing(count)}. Open Export to see ${count === 1 ? "it" : "them"}.`,
  showFlash: "Show me",
  calmFlashes: (count: number) => `Ask Aira to calm ${count === 1 ? "it" : "them"}`,
  calm: (parts: readonly Part[]) =>
    `Calm the fast flashes in this video, so that they harm nobody: ${parts.map(({ from, to, shots: [one, other], shapes }) => `${from} to ${to} in ${one === other ? `shot ${String(one)}` : `shots ${String(one)} to ${String(other)}`}${shapes.length === 0 ? "" : ` (${shapes.map(lower).join(", ")})`}`).join("; ")}.`,
  about: (seconds: number, count: number, quality: "quick" | "best") =>
    `${count === 2 ? "Two" : "Three"} MP4s of ${seconds.toFixed(1)} seconds with sound, made one after another.${quality === "quick" ? " Fast motion is less smooth." : ""}`,
  make: "Make the videos",
  makeAgain: "Make again",
  saveLabel: "Save",
  save: (shape: Shape) => `Save ${lower(shape)}`,
  askAira: (shape: Shape) => `Ask Aira to fit this ${lower(shape)}`,
  changedIn: (shape: Shape) => `Changed in ${lower(shape)} only`,
  changeInAll: "Change in all",
  goneIn: (shape: Shape) => `Deleted in ${lower(shape)} only`,
  goneInAll: "Delete in all",
  bringBack: "Bring it back",
  lostIn: {
    hidden: (shape: Shape) => `It would be hidden in ${lower(shape)}`,
    crowded: (shape: Shape) => `It wouldn't fit in ${lower(shape)}`,
  },
  fitThere: "Ask Aira to fit it there",
  askPlace: (things: readonly string[], to: readonly Shape[], from: Shape) =>
    `Place ${things.map((each) => `“${each}”`).join(" and ")} in ${to.map(lower).join(" and ")} so that it can be seen and read, close to where it is in ${lower(from)}.`,
  sameAs: (made: Shape) => `Same as ${lower(made)}`,
  everyFormat: (made: Shape) => `This would change every format. Do it in ${lower(made)}.`,
  more: (shape: Shape) => `More for ${lower(shape)}`,
  again: (made: Shape) => `Start again from ${lower(made)}`,
  begun: (shape: Shape, made: Shape) => `${names[shape]} starts again from ${lower(made)}`,
  ask: (shape: Shape) => `Lay this video out in ${lower(shape)} too, shot by shot.`,
} as const
