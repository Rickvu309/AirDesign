import { harness, ok, pullAnswer, same } from "./land-harness.mjs"

const checkCommand = `pnpm land --check --title "..." --body-file <file>`
const namesCheck = (run) => run.said.at(-1).includes(checkCommand)
const pushes = (run) => run.log.some((line) => line.startsWith("git push"))
const longTitle = `Add pnpm land, which checks, pushes, queues and follows a pull request to merged`

const refusedTitle = harness({ pull: null, args: ["--title", longTitle, "--body-file", "/tmp/body.md"] })
same("a --title over the limit stops", await refusedTitle.run(), 1)
same("and names the command that checks a title and a body without landing", namesCheck(refusedTitle), true)

const checkedTitle = harness({
  pull: null,
  args: ["--check", "--title", longTitle, "--body-file", "/tmp/body.md"],
})
same("--check stops a title over the limit", await checkedTitle.run(), 1)
same("and names that same check command", namesCheck(checkedTitle), true)
same("and pushes nothing", pushes(checkedTitle), false)

const oldTitle = harness({
  pull: { number: 412, baseRefName: "main", url: "u", title: "Add the deck list.", body: "" },
})
same("an open pull request whose title breaks the rule names the check command", await oldTitle.run(), 1)
same("and names the command that checks a title and a body without landing", namesCheck(oldTitle), true)

const proofless = harness({
  pull: null,
  bodyText: "## What changes\n\nA.\n",
  args: ["--title", "Add land", "--body-file", "/tmp/body.md", "--check"],
})
same("a body file that opens with neither lead stops", await proofless.run(), 1)
same("and names the command that checks a title and a body without landing", namesCheck(proofless), true)
same("and pushes nothing", pushes(proofless), false)

const checkedPair = harness({
  pull: null,
  args: ["--check", "--title", "Add land", "--body-file", "/tmp/body.md"],
})
same("--check with a title and a body file judges both and stops before the push", await checkedPair.run(), 0)
same("and pushes nothing", pushes(checkedPair), false)
same("and stamps the commit", checkedPair.log.includes("stamp"), true)

const unread = harness({ pull: null, bodyText: null, args: ["--title", "Add land", "--body-file", "/tmp/none.md"] })
same("a body file that cannot be read stops", await unread.run(), 1)
same("and names the command that checks a title and a body without landing", namesCheck(unread), true)

const openWatched = () => {
  const run = harness({
    pull: null,
    args: ["--title", "Add land", "--body-file", "/tmp/body.md", "--watch"],
    reads: [pullAnswer(), pullAnswer({ merged: true })],
  })
  run.context.gh = ((original) => (command) => {
    if (
      command[0] === "api" &&
      command[1]?.includes("/pulls?head=") &&
      run.log.some((line) => line.startsWith("gh pr create"))
    )
      return ok(JSON.stringify([{ number: 394, baseRefName: "main", url: "u", isCrossRepository: false }]))
    return original(command)
  })(run.context.gh)
  return run
}
const watchedOpen = openWatched()
same("--watch with a title and a body file opens the pull request, then follows it", await watchedOpen.run(), 0)
same(
  "it does not stop and repeat the land command without --watch",
  watchedOpen.said.some((line) => line.includes("has no open pull request")),
  false,
)
same(
  "it opens the pull request with that title and body file",
  watchedOpen.log.some(
    (line) => line === "gh pr create --base main --head land-command --title Add land --body-file /tmp/body.md",
  ),
  true,
)
same(
  "and follows until merged",
  watchedOpen.said.some((line) => line.includes("merged. pull request 394 is on main.")),
  true,
)

const watchedRetitle = harness({
  pull: { number: 412, baseRefName: "main", url: "u", title: "Add pnpm land", body: "## Proof\n\nRan it.\n" },
  args: ["--watch", "--title", "Add land", "--body-file", "/tmp/body.md"],
  reads: [pullAnswer(), pullAnswer({ merged: true })],
})
same("--watch applies a new title and body, then follows", await watchedRetitle.run(), 0)
same("it edits the pull request", watchedRetitle.edits, [
  {
    path: "repos/Rickvu309/AirDesign/pulls/412",
    fields: { title: "Add land", body: "**Now:** A.\n**Proof:** Ran it.\n" },
  },
])

const checkDespiteWatch = harness({ pull: null, args: ["--check", "--watch"] })
same("--check with --watch and no pull request still checks", await checkDespiteWatch.run(), 0)
same("and pushes nothing", pushes(checkDespiteWatch), false)
same("and stamps the commit", checkDespiteWatch.log.includes("stamp"), true)

const watchedNumber = harness({
  args: ["--watch", "--pr", "394", "--title", "Add land", "--body-file", "/tmp/body.md"],
  branch: "main",
})
same("--watch --pr with a title stops before it lands the current branch", await watchedNumber.run(), 1)
same("it stops before contacting GitHub", watchedNumber.log, [])
same(
  "and names the command that sets the title from the pull request's branch",
  watchedNumber.said.at(-1),
  'STOPPED: --watch --pr follows that pull request. Set its title and body from its branch: pnpm land --title "..." --body-file <file> --watch.',
)

const watchedTitleOnly = harness({
  pull: { number: 412, baseRefName: "main", url: "u", title: "Add the deck list.", body: "## Proof\n\nRan it.\n" },
  args: ["--watch", "--title", "Add the deck list"],
  reads: [pullAnswer(), pullAnswer({ merged: true })],
})
same("--watch with only a title retitles, then follows", await watchedTitleOnly.run(), 0)
same("and edits only the title", watchedTitleOnly.edits, [
  { path: "repos/Rickvu309/AirDesign/pulls/412", fields: { title: "Add the deck list" } },
])
