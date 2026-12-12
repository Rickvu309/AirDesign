export const sharedDeckCopy = {
  home: "AirDesign home",
  signIn: "Sign in",
  sharedBy: (owner: string) => `${owner} shared this deck.`,
  sharedToEdit: (owner: string | null) =>
    owner === null ? "Sign in to edit this deck." : `${owner} shared this deck. Sign in to edit it.`,
  counter: (at: number, count: number) => `${at} / ${count}`,
  closedTitle: "Sign in to open this deck",
  tooLarge: (megabytes: number) =>
    `This deck holds more than ${String(megabytes)} MB of layers, too much to show here.`,
  opening: "Opening shared deck",
} as const
