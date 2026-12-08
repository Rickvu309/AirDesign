export const stateOf = (at: number, now: number) => (now < 0 ? "" : at < now ? "Done" : at === now ? "Now" : "Later")
