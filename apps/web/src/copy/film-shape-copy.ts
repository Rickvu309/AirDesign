const names = { wide: "Wide", tall: "Upright", square: "Square" } as const
type Shape = keyof typeof names

const lower = (shape: Shape) => names[shape].toLowerCase()

export const filmShapeCopy = {
  label: "Format",
  names,
  named: (name: string, shape: Shape) => `${name} ${lower(shape)}`,
  notLaid: "Not laid out",
  askAira: "Ask Aira",
  more: (shape: Shape) => `More for ${lower(shape)}`,
  again: (made: Shape) => `Start again from ${lower(made)}`,
  begun: (shape: Shape, made: Shape) => `${names[shape]} starts again from ${lower(made)}`,
  shrunk: (shape: Shape, made: Shape) =>
    `This shot is the ${lower(made)} one made smaller. Aira can lay the video out for ${lower(shape)}, with larger words and new line breaks.`,
  ask: (shape: Shape) => `Lay this video out in ${lower(shape)} too, shot by shot.`,
} as const
