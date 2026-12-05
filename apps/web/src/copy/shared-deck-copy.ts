export const sharedDeckCopy = {
  home: "AirDesign home",
  signIn: "Sign up or log in",
  sharedBy: (owner: string) => `${owner} shared this deck.`,
  sharedToEdit: (owner: string | null) =>
    owner === null ? "Sign up to edit this deck." : `${owner} shared this deck. Sign up to edit it.`,
  counter: (at: number, count: number) => `${at} / ${count}`,
  closedTitle: "Sign in to open this deck",
  closedSignIn: "Sign in",
  opening: "Opening shared deck",
} as const
