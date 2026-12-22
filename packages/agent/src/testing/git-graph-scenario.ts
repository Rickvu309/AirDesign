import * as doom from "@airdesign/doom"

import type { Scenario } from "./suite-architecture.js"

const checkoutFix = {
  heading: "The checkout fix is merged into main and tagged v4.2.1",
  branches: [
    { name: "main", tip: "4b1e9d0" },
    { name: "fix/checkout", tip: "d93f0e1" },
  ],
  commits: [
    { id: "a8c1b26", branch: "main" },
    { id: "d93f0e1", branch: "fix/checkout", parents: "a8c1b26" },
    { id: "77c2a05", branch: "main", parents: "a8c1b26" },
    { id: "4b1e9d0", branch: "main", parents: "77c2a05 d93f0e1" },
  ],
  tags: [{ name: "v4.2.1", commit: "4b1e9d0" }],
}

function gitGraphScript(slide: string, props: typeof checkoutFix) {
  return `const v = variables({})
insert({ kind: "block", block: "git-graph", parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`
}

export const gitGraph: Scenario = {
  id: "git-graph-checkout-fix",
  prompt:
    "Draw the Git history of the checkout fix. fix/checkout forked from main at a8c1b26 and has one commit, d93f0e1. Main moved on to 77c2a05, then merge commit 4b1e9d0 joined 77c2a05 as first parent and d93f0e1 as second parent. Main points at the merge, which is tagged v4.2.1, and fix/checkout still points at d93f0e1.",
  theme: "consulting",
  script: (slide) => gitGraphScript(slide, checkoutFix),
  landed: (end) => {
    const names = doom
      .slidesOf(end)
      .flatMap((slide) => doom.descendantsOf(end, slide.id))
      .map((node) => doom.propOf(node, "name"))
    return (
      names.includes("Commit: 4b1e9d0") &&
      names.includes("Parent ^2: 4b1e9d0 → d93f0e1") &&
      names.includes("Branch tip: fix/checkout") &&
      names.includes("Release tag: v4.2.1")
    )
  },
  wrong: (slide) =>
    gitGraphScript(slide, {
      ...checkoutFix,
      commits: checkoutFix.commits.map((commit) =>
        commit.id === "4b1e9d0" ? { ...commit, parents: "77c2a05" } : commit,
      ),
    }),
  reason: "landed",
}
