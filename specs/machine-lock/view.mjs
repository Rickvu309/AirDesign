const who = { a: "check a", b: "check b (a's worktree)", c: "check c" }

export const state = (v) =>
  Object.keys(who)
    .map((p) => `${who[p]} ${v.pc[p]}${v.file[p] ? ` with ticket ${v.num[p]}` : ""}`)
    .join(", ") + (v.holder === "none" ? ", lane free" : `, ${who[v.holder]} holds the lane`)

export const step = (action) =>
  ({
    Queue: "a check takes the next number and writes its ticket",
    Look: "a waiting check drops dead tickets, then leaves for a newer twin, takes the lane, or keeps waiting",
    Release: "the holder finishes and lets the lane go",
    Die: "a check dies or is stopped by the hang limit; the kernel frees its flock",
    Done: "every check has ended",
  })[action] ?? null

export const title = "Three checks queue for one check lane"
