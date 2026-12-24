import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { beforeAfterNeed, picturesNamed } from "./before-after.mjs"
import { githubPictures, localPictures, pullHoldsPicture } from "./branch-picture.mjs"
import { bodyFaults, leadFaults } from "./pr-body.mjs"
import { picture } from "./test-picture.mjs"
import { runner } from "../land-pull/land-git.mjs"
import { same } from "../shared/same.mjs"

const repository = "Rickvu309/AirDesign"
const panel = "before-after/pr-12-panel.png"
const seenFile = { name: "apps/web/src/aira/aira-panel.tsx", status: "modified" }
const naming = (...names) => `**Now:** A.\n**Proof:** B.\n\n## Before / after\n\n${names.join("\n")}\n`
const added = (name, bytes) => ({ name, status: "added", bytes })
const removed = (name) => ({ name, status: "removed" })
const good = picture()

const github = (pulls) => {
  const commits = {}
  const blobs = {}
  for (const [number, list] of Object.entries(pulls))
    for (const [at, files] of list.entries()) commits[`c${number}x${at}`] = files
  return (args) => {
    const at = args.find((arg) => arg.startsWith("repos/")).replace(`repos/${repository}/`, "")
    const [, number] = at.match(/^pulls\/(\d+)\/commits/) ?? []
    if (number !== undefined) return pulls[number].map((_, index) => `c${number}x${index}\n`).join("")
    const [, commit] = at.match(/^commits\/(.+)$/) ?? []
    if (commit !== undefined)
      return commits[commit]
        .map(({ name, status, bytes }) => {
          const blob = `${commit}-${name.replaceAll("/", "-")}`
          blobs[blob] = bytes
          return JSON.stringify({ name, status, blob })
        })
        .join("\n")
    const [, blob] = at.match(/^git\/blobs\/(.+)$/) ?? []
    if (blob !== undefined) return JSON.stringify({ size: blobs[blob].length, content: blobs[blob].toString("base64") })
    throw new Error(`unexpected ${args.join(" ")}`)
  }
}

const judge = ({
  commits = [],
  pulls = { 12: commits },
  body = naming(`\`${panel}\``),
  listed = [],
  branch = "work",
  sameRepository = true,
}) => {
  const files = [seenFile, ...listed]
  const changedFiles = files.map((file) => file.name)
  const pictures = githubPictures({
    api: github(pulls),
    repository,
    number: "12",
    branch,
    sameRepository,
    listed: files,
    body,
  })
  return {
    faults: bodyFaults(body, { changedFiles, repository, pictures }),
    needed: beforeAfterNeed({ changedFiles, body, repository, pictures }).needed,
    links: pictures.links,
  }
}

const passes = (what, given) => {
  const { faults, needed } = judge(given)
  same(what, [faults, needed], [[], false])
}
const fails = (what, given, words) => {
  const { faults, needed } = judge(given)
  same(what, [faults.length > 0, faults.some((fault) => fault.includes(words))], [true, true])
  same(`${what}, and the label asks for one`, needed, true)
}

const carried = [[added(panel, good)], [removed(panel)]]
passes("a picture added and then removed in this pull request's commits is proof", { commits: carried })
same("and bar links to the commit that holds it", judge({ commits: carried }).links, [
  `https://github.com/${repository}/blob/c12x0/${panel}`,
])
passes("a link to the file names it too", {
  commits: carried,
  body: naming(`[The panel](https://github.com/${repository}/blob/${"a".repeat(40)}/${panel})`),
})

fails(
  "a visible change that names no picture",
  { commits: carried, body: naming("To be added.") },
  "has no ## Before / after",
)
fails(
  "a picture named outside the section",
  { commits: carried, body: `${panel}\n\n## Before / after\n\nSoon.\n` },
  "has no ## Before / after",
)
fails("a picture no commit holds", { commits: [[]] }, "no commit of pull request 12 holds it")
fails("a picture only ever removed", { commits: [[removed(panel)]] }, "no commit of pull request 12 holds it")
fails(
  "another file name in the same folder",
  { commits: [[added("before-after/pr-12-other.png", good)]] },
  "no commit of",
)
fails("an empty file", { commits: [[added(panel, Buffer.alloc(0))], [removed(panel)]] }, "is an empty file")
fails("a text file named .png", { commits: [[added(panel, Buffer.from("soon"))], [removed(panel)]] }, "is not a PNG")
fails(
  "a blank picture",
  {
    commits: [
      [
        added(
          panel,
          picture(800, 400, () => 255),
        ),
      ],
      [removed(panel)],
    ],
  },
  "one flat colour",
)
fails("an icon", { commits: [[added(panel, picture(64, 64))], [removed(panel)]] }, "too small")
fails("a file over the size limit", { commits: [[added(panel, Buffer.alloc(3 * 1024 * 1024 + 1))]] }, "over 3 MB")
fails(
  "the picture of another pull request",
  {
    pulls: { 12: [[added("before-after/pr-9-panel.png", good)]], 9: carried },
    body: naming("before-after/pr-9-panel.png"),
  },
  "is a picture of pull request 9",
)
fails(
  "a picture elsewhere in the repository",
  { commits: carried, body: naming("apps/web/public/pr-12-x.png") },
  "has no ##",
)
fails(
  "one good picture beside a missing one",
  { commits: carried, body: naming(panel, "before-after/pr-12-phone.png") },
  "before-after/pr-12-phone.png is named",
)
fails(
  "a picture left in the branch",
  { commits: [carried[0]], listed: [{ name: panel, status: "added" }] },
  "still in the branch",
)
fails(
  "the newest version is the one judged",
  { commits: [...carried, [added(panel, Buffer.alloc(0))], [removed(panel)]] },
  "is an empty file",
)

const other = { 9: [[added("before-after/pr-9-panel.png", good)], [removed("before-after/pr-9-panel.png")]], 12: [[]] }
passes("a revert names the picture of the pull request it reverts", {
  pulls: other,
  body: naming("`before-after/pr-9-panel.png`"),
  branch: "red-main/revert-abc",
})
const forkRevert = judge({
  pulls: other,
  body: naming("before-after/pr-9-panel.png"),
  branch: "red-main/revert-abc",
  sameRepository: false,
})
same(
  "a fork cannot borrow a picture by naming its branch like a revert",
  [forkRevert.faults.length > 0, forkRevert.needed],
  [true, true],
)
fails(
  "a body that names more pictures than anyone reads",
  { commits: carried, body: naming(...Array.from({ length: 11 }, (_, at) => `before-after/pr-12-${at}.png`)) },
  "names 11 pictures",
)
same(
  "a body judged without reading the commits is not trusted",
  bodyFaults(naming(panel), { changedFiles: [seenFile.name], repository }).length,
  1,
)
same(
  "a name is read once, and whole",
  picturesNamed(naming(panel, panel, "x-before-after/pr-1-a.png", "before-after/pr-1-a.png.txt")),
  [panel],
)
same(
  "a plain lead is enough when the branch carries the picture",
  leadFaults(naming(panel), { changedFiles: [seenFile.name], repository }),
  [],
)

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "branch-picture-"))
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }))
const run = (...args) =>
  execFileSync("git", ["-c", "user.name=A", "-c", "user.email=a@example.com", ...args], {
    cwd: folder,
    encoding: "utf8",
  })
run("init", "-q", "-b", "work")
run("commit", "-q", "--allow-empty", "-m", "Start")
run("update-ref", "refs/remotes/origin/main", "HEAD")
const local = () => localPictures({ git: runner("git", folder), body: naming(panel) }).faults
same("land says when no commit holds the picture", local()[0].includes("no commit of pull request 12 holds it"), true)
fs.mkdirSync(path.join(folder, "before-after"))
fs.writeFileSync(path.join(folder, panel), good)
run("add", ".")
run("commit", "-q", "-m", "Show")
same("land says when the picture is still there", local()[0].includes("still in the branch"), true)
run("rm", "-q", panel)
run("commit", "-q", "-m", "Take out")
same("land accepts a picture added and removed", local(), [])
const side = runner("git", folder)
const fetched = (args) => (args[0] === "fetch" ? { status: 0, stdout: "", stderr: "" } : side(args))
same("land sees that the branch carried a picture", pullHoldsPicture({ git: fetched, number: 12, head: "work" }), true)
run("checkout", "-q", "-b", "trunk", "origin/main")
same("and that a branch did not", pullHoldsPicture({ git: fetched, number: 12, head: "trunk" }), false)
run("commit", "-q", "--allow-empty", "-m", "Trunk")
run("merge", "-q", "--no-ff", "-m", "Join", "work")
same("and finds one on a merged side branch", pullHoldsPicture({ git: fetched, number: 12, head: "trunk" }), true)

fs.writeFileSync(
  path.join(folder, "gh"),
  `#!/usr/bin/env node
const args = process.argv.slice(2)
const at = args.find((arg) => arg.startsWith("repos/")) ?? ""
const say = (value) => console.log(JSON.stringify(value))
if (at.includes("/pulls/12/files")) say({ name: "${seenFile.name}", status: "modified", patch: "+a" })
else if (at.includes("/pulls/12/commits")) console.log("c1\\nc2")
else if (at.endsWith("/commits/c1")) say({ name: "${panel}", status: "added", blob: "b1" })
else if (at.endsWith("/commits/c2")) say({ name: "${panel}", status: "removed", blob: "b1" })
else if (at.includes("/git/blobs/b1")) say({ size: 9, content: process.env.FAKE_PICTURE })
else if (at.includes("/compare/")) console.log("f".repeat(40))
else if (at.includes("/contents/")) console.log("{}")
else if (at.includes("/pulls/12")) say({ head: "h", headRef: "work", base: "b", baseRef: "main", files: 1, title: "Show it", body: process.env.FAKE_BODY, author: { login: "a", type: "User", association: "MEMBER" } })
`,
  { mode: 0o755 },
)
const bar = (bytes, body = naming(panel)) =>
  spawnSync(process.execPath, [new URL("./bar.mjs", import.meta.url).pathname, repository, "12"], {
    encoding: "utf8",
    env: {
      ...process.env,
      PATH: `${folder}:${process.env.PATH}`,
      FAKE_BODY: body,
      FAKE_PICTURE: bytes.toString("base64"),
    },
  })
const passed = bar(good)
same("the bar command passes a real picture", [passed.status, passed.stderr], [0, ""])
same("and prints where to open it", passed.stdout.includes(`/blob/c1/${panel}`), true)
same("and that only a squash may merge it", passed.stdout.includes("with a squash only"), true)
same("the bar command fails an empty one", bar(Buffer.alloc(0)).status, 1)
same("the bar command fails a body that names none", bar(good, naming("Soon.")).status, 1)

console.log("branch-picture tests passed")
