const names = { wide: "Wide", tall: "Upright", square: "Square" } as const
type Shape = keyof typeof names

const differing = {
  place: "Place",
  size: "Size",
  lines: "Line breaks",
  hidden: "Hidden",
  shown: "Shown",
  look: "Look",
  moves: "Movement",
  camera: "Camera",
  side: "Direction",
} as const

const lower = (shape: Shape) => names[shape].toLowerCase()

export const filmShapeCopy = {
  label: "Format",
  names,
  named: (name: string, shape: Shape) => `${name} ${lower(shape)}`,
  shot: "This shot",
  notLaid: "Not laid out",
  askAira: "Ask Aira",
  count: (count: number) => (count === 1 ? "1 difference" : `${String(count)} differences`),
  title: (shape: Shape) => `Only in ${lower(shape)}`,
  differs: (found: readonly (keyof typeof differing)[], inside: number) => {
    const own = found.map((each, at) => (at === 0 ? differing[each] : differing[each].toLowerCase())).join(", ")
    const more = `${String(inside)} inside`
    return inside === 0 ? own : own === "" ? more : `${own}, ${more}`
  },
  same: (made: Shape) => `Same as ${lower(made)}`,
  sameFor: (name: string, made: Shape) => `${name}: same as ${lower(made)}`,
  nowSame: (name: string, made: Shape) => `${name} is the same as ${lower(made)} now`,
  shrunk: (shape: Shape, made: Shape) =>
    `This shot is the ${lower(made)} one made smaller. Aira can lay the film out for ${lower(shape)}, with larger words and new line breaks.`,
  ask: (shape: Shape) => `Lay this film out in ${lower(shape)} too, shot by shot.`,
} as const
