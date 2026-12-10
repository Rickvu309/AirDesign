import { harness, pullAnswer, same } from "./land-harness.mjs"

const greenChecks = {
  contexts: [{ __typename: "CheckRun", name: "ci", conclusion: "SUCCESS", status: "COMPLETED" }],
}
const green = (head) => pullAnswer({ ...greenChecks, head })
const merges = (run) => run.log.filter((line) => line.startsWith("gh pr merge"))

const own = {
  number: 394,
  baseRefName: "main",
  url: "https://github.com/Rickvu309/AirDesign/pull/394",
  title: "Add pnpm land",
  body: "## Proof\n\nRan it.\n",
  headRefName: "land-command",
  headRefOid: "aaaa1111",
  isCrossRepository: false,
}
const fork = {
  number: 999,
  baseRefName: "main",
  url: "https://github.com/Rickvu309/AirDesign/pull/999",
  title: "Add pnpm land",
  body: "## Proof\n\nRan it.\n",
  headRefName: "land-command",
  headRefOid: "bbbb2222",
  isCrossRepository: true,
}

const collided = harness({
  args: ["--title", "Add land", "--body-file", "/tmp/body.md"],
  pulls: [fork, own],
  reads: [green("aaaa1111"), green("aaaa1111"), pullAnswer({ head: "aaaa1111", merged: true })],
})
same("a branch whose name a fork's newer pull request shares still lands", await collided.run(), 0)
same("it merges its own pull request, never the fork's", merges(collided), [
  "gh pr merge 394 --rebase --match-head-commit aaaa1111",
])
same(
  "and edits only its own",
  collided.edits.map((edit) => edit.path),
  ["repos/Rickvu309/AirDesign/pulls/394"],
)

const onlyFork = harness({ args: ["--watch"], pulls: [fork], reads: [green("bbbb2222")] })
same("--watch on a branch only a fork's pull request names stops", await onlyFork.run(), 1)
same("and merges nothing", merges(onlyFork), [])

const unpinned = harness({ args: ["--watch", "--pr", "999"], branch: "main", pull: fork, reads: [green("bbbb2222")] })
same("--watch --pr on a fork's pull request without the reviewed head stops", await unpinned.run(), 1)
same("and merges nothing", merges(unpinned), [])
same(
  "it names the flag that pins the reviewed head",
  unpinned.said.some((line) => line.includes("--head <")),
  true,
)

const moved = harness({
  args: ["--watch", "--pr", "999", "--head", "bbbb2222"],
  branch: "main",
  pull: fork,
  reads: [green("cccc3333")],
})
same("a fork's head pushed after the review is never merged", await moved.run(), 1)
same("not even with green ci on the new head", merges(moved), [])

const pinned = harness({
  args: ["--watch", "--pr", "999", "--head", "bbbb2222"],
  branch: "main",
  pull: fork,
  reads: [green("bbbb2222"), green("bbbb2222"), pullAnswer({ head: "bbbb2222", merged: true })],
})
same("a fork's pull request lands at the head that was reviewed", await pinned.run(), 0)
same("and only that head", merges(pinned), ["gh pr merge 999 --rebase --match-head-commit bbbb2222"])

const retargeted = harness({
  args: ["--watch", "--pr", "999", "--head", "bbbb2222"],
  branch: "main",
  pull: fork,
  reads: [green("bbbb2222"), pullAnswer({ ...greenChecks, head: "bbbb2222", base: "green" })],
})
same("a pull request moved off main after the review stops", await retargeted.run(), 1)
same("and merges nothing into the branch it now targets", merges(retargeted), [])

const stale = harness({
  args: ["--watch", "--pr", "999", "--head", "bbbb2222"],
  branch: "main",
  pull: { ...fork, headRefOid: "cccc3333" },
  reads: [green("cccc3333")],
})
same("a pinned head the pull request no longer has stops before following", await stale.run(), 1)
same("and merges nothing", merges(stale), [])

const ownByNumber = harness({
  args: ["--watch", "--pr", "394"],
  branch: "main",
  pull: own,
  reads: [green("aaaa1111"), green("aaaa1111"), pullAnswer({ head: "aaaa1111", merged: true })],
})
same("a pull request from this repository lands by number with no pinned head", await ownByNumber.run(), 0)
same("at its head", merges(ownByNumber), ["gh pr merge 394 --rebase --match-head-commit aaaa1111"])

const lookups = harness({ args: ["--watch"], reads: [pullAnswer({ merged: true })] })
await lookups.run()
same(
  "the branch lookup asks GitHub only for pull requests whose head is in this repository's owner, so no number of forks can push it off a page",
  lookups.log.filter((line) => line.includes("/pulls?head=")).map((line) => line.split(" ")[2].split("&")[0]),
  ["repos/Rickvu309/AirDesign/pulls?head=Rickvu309%3Aland-command"],
)
