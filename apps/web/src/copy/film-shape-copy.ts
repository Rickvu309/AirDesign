const names = { wide: "Wide", tall: "Upright", square: "Square" } as const
type Shape = keyof typeof names

const lower = (shape: Shape) => names[shape].toLowerCase()

const inDownloads = (saved: readonly Shape[]) =>
  saved.length === 1
    ? `${names[saved[0]!]} is in your downloads.`
    : `${names[saved[0]!]} and ${lower(saved[1]!)} are in your downloads.`

export const filmShapeCopy = {
  label: "Format",
  names,
  suffix: lower,
  every: (all: readonly Shape[], shown: Shape) => {
    if (all.length === 3) return "All three"
    return all.includes(shown) ? "Both" : `${names[all[0]!]} and ${lower(all[1]!)}`
  },
  making: (shape: Shape, at: number, count: number) => `${names[shape]}, ${String(at)} of ${String(count)}`,
  allMade: (count: number) =>
    `${count === 2 ? "Both" : "All three"} videos are in your downloads. If your browser held one back, save it here.`,
  failed: (shape: Shape, saved: readonly Shape[]) =>
    `The ${lower(shape)} video couldn't be made. ${saved.length === 0 ? "" : `${inDownloads(saved)} `}Check your connection or choose a smaller size, then try again.`,
  stopped: (saved: readonly Shape[]) => `Stopped. ${inDownloads(saved)}`,
  flashes: (shape: Shape, parts: readonly (readonly [string, string])[]) =>
    `The ${lower(shape)} picture flashes fast from ${parts.map(([from, to]) => `${from} to ${to}`).join(", ")}.`,
  flashHarm: "That can harm people who react to flashing light.",
  about: (seconds: number, count: number, quality: "quick" | "best") =>
    `${count === 2 ? "Two" : "Three"} MP4s of ${seconds.toFixed(1)} seconds with sound, made one after another.${quality === "quick" ? " Fast motion is less smooth." : ""}`,
  make: "Make the videos",
  saveLabel: "Save",
  save: (shape: Shape) => `Save ${lower(shape)}`,
  notLaid: "Not laid out",
  askAira: "Ask Aira",
  more: (shape: Shape) => `More for ${lower(shape)}`,
  again: (made: Shape) => `Start again from ${lower(made)}`,
  begun: (shape: Shape, made: Shape) => `${names[shape]} starts again from ${lower(made)}`,
  shrunk: (shape: Shape, made: Shape) =>
    `This shot is the ${lower(made)} one made smaller. Aira can lay the video out for ${lower(shape)}, with larger words and new line breaks.`,
  ask: (shape: Shape) => `Lay this video out in ${lower(shape)} too, shot by shot.`,
} as const
