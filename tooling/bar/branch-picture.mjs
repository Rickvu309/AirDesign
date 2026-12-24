import { pictureFolder, picturesNamed } from "./before-after.mjs"
import { succeeds } from "../land-pull/land-git.mjs"
import { pngFault } from "./png.mjs"

const heaviest = 3 * 1024 * 1024
const mostNames = 10
const revertBranch = /^red-main\/revert-/

const numberIn = (name) => Number(name.slice(pictureFolder.length).match(/^pr-(\d+)-/)[1])

const leftFault = (name) =>
  `${JSON.stringify(name)} is still in the branch, so merging would put the picture in main. Remove it in its own commit after the one that adds it; the check reads it from the earlier commit.`

const notCommitted = (name, number) =>
  `${name} is named under Before / after, and no commit of pull request ${number} holds it. Commit the picture under that name, remove it in the next commit, and push both.`

const jsonLines = (text) =>
  text
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line))

const committed = ({ api, repository, number, names }) => {
  const found = new Map()
  const commits = api(["--paginate", `repos/${repository}/pulls/${number}/commits?per_page=100`, "--jq", ".[].sha"])
    .split("\n")
    .filter((sha) => sha !== "")
  for (const commit of commits.toReversed()) {
    if (names.every((name) => found.has(name))) break
    const files = jsonLines(
      api([
        `repos/${repository}/commits/${commit}`,
        "--jq",
        `.files[] | select(.filename | startswith("${pictureFolder}")) | {name: .filename, status, blob: .sha} | @json`,
      ]),
    )
    for (const { name, status, blob } of files)
      if (status !== "removed" && !found.has(name)) found.set(name, { commit, blob })
  }
  return found
}

const contentFault = ({ api, repository, blob }) => {
  const { size, content } = JSON.parse(
    api([
      `repos/${repository}/git/blobs/${blob}`,
      "--jq",
      `{size, content: (if .size > ${heaviest} then "" else .content end)} | @json`,
    ]),
  )
  if (size > heaviest) return "is over 3 MB. Crop it to the part that changed"
  return pngFault(Buffer.from(content, "base64"))
}

export const githubPictures = ({ api, repository, number, branch, sameRepository, listed, body }) => {
  const names = picturesNamed(body)
  const faults = listed
    .filter((file) => file.name.startsWith(pictureFolder) && file.status !== "removed")
    .map((file) => leftFault(file.name))
  const links = []
  if (names.length > mostNames)
    return {
      faults: [...faults, `Before / after names ${names.length} pictures, over the limit of ${mostNames}.`],
      links,
    }
  const reverts = sameRepository === true && revertBranch.test(branch ?? "")
  const mine = names.filter((name) => reverts || numberIn(name) === Number(number))
  for (const name of names.filter((each) => !mine.includes(each)))
    faults.push(
      `${name} is a picture of pull request ${numberIn(name)}, not of this one. Name this one's picture ${pictureFolder}pr-${number}-<what it shows>.png.`,
    )
  for (const pull of new Set(mine.map(numberIn))) {
    const wanted = mine.filter((name) => numberIn(name) === pull)
    const found = committed({ api, repository, number: pull, names: wanted })
    for (const name of wanted) {
      const at = found.get(name)
      const fault = at === undefined ? undefined : contentFault({ api, repository, blob: at.blob })
      if (at === undefined) faults.push(notCommitted(name, pull))
      else if (fault !== undefined) faults.push(`${name} ${fault}.`)
      else links.push(`https://github.com/${repository}/blob/${at.commit}/${name}`)
    }
  }
  return { faults, links }
}

export const pullHoldsPicture = ({ git, number, head }) => {
  succeeds(git(["fetch", "origin", `pull/${number}/head`]), `could not fetch the head of pull request ${number}`)
  const listed = git(["log", "--full-history", "--format=%H", `origin/main..${head}`, "--", pictureFolder])
  return succeeds(listed, `could not look for pictures in pull request ${number}`).trim() !== ""
}

export const localPictures = ({ git, body }) => {
  const faults = picturesNamed(body).flatMap((name) => {
    if (git(["cat-file", "-e", `HEAD:${name}`]).status === 0) return [leftFault(name)]
    const adds = git(["log", "--diff-filter=AM", "--format=%H", "origin/main..HEAD", "--", name])
    return adds.stdout.trim() === "" ? [notCommitted(name, numberIn(name))] : []
  })
  return { faults, links: [] }
}
