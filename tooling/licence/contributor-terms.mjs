import fs from "node:fs"
import path from "node:path"

export const agreementFile = "CLA.md"
export const signedFile = "tooling/licence/signed.txt"
const insiders = new Set(["OWNER", "MEMBER", "COLLABORATOR"])

export const termsHeading = "## Contribution terms"

export const termsParagraph = {
  off: "A contribution is licensed under the licence of the folder it changes: AGPL-3.0 for most of the repository, MIT for the folders `NOTICE` names. This is how GitHub's terms of service treat a contribution to a repository that has a licence.",
  on: `Before your first pull request is merged, read the contributor licence agreement in \`${agreementFile}\` and agree to it by adding your GitHub login, on its own line, to \`${signedFile}\` in that pull request. You keep the copyright to your work. The agreement lets the copyright holder license your contribution under other terms too, such as the commercial licence sold beside AGPL-3.0. A check refuses a pull request from outside the project until its author has agreed; the owner, members and collaborators are not asked.`,
}

export const signedLogins = (text) =>
  new Set(
    text
      .split("\n")
      .map((line) => line.trim().toLowerCase())
      .filter((line) => line !== ""),
  )

export const repositoryBots = new Set(["github-actions[bot]"])

export const agreementFaults = (root, state) =>
  state === "on" && !fs.existsSync(path.join(root, agreementFile))
    ? [
        `contributor terms are on, but ${agreementFile} is missing. Add the agreement text there and list it in the layout of the root pack.yml, or switch them off: pnpm licence set contributorTerms=off`,
      ]
    : []

const linesMarked = (patch, mark) =>
  patch
    .split("\n")
    .filter((line) => line.startsWith(mark))
    .map((line) => line.slice(1).trim())
    .filter((line) => line !== "")

export const pullTermsFaults = ({ state, signed, author, listed }) => {
  if (state !== "on") return []
  const login = String(author?.login ?? "")
  const own = login.toLowerCase()
  const insider = insiders.has(author?.association)
  const listFile = listed.find((file) => file.name === signedFile || file.before === signedFile)
  const added = listFile?.patch == null ? [] : linesMarked(listFile.patch, "+")
  const removed = listFile?.patch == null ? [] : linesMarked(listFile.patch, "-")
  const listFaults =
    listFile === undefined
      ? []
      : listFile.status !== "modified" || listFile.patch == null
        ? [`${signedFile} may only gain lines in a pull request, and this one ${listFile.status} it. Put it back.`]
        : [
            ...added
              .filter((line) => line.toLowerCase() !== own)
              .map(
                (line) =>
                  `${signedFile} gains "${line}", but a login may be added only by its own author, in a pull request that author opened: the line is their signature. Take it out.`,
              ),
            ...(insider ? [] : removed.filter((line) => line.toLowerCase() !== own)).map(
              (line) =>
                `${signedFile} loses "${line}", but a signature on main is removed only by the owner or a member, never by a pull request from outside. Put it back.`,
            ),
          ]
  if (login === "")
    return [...listFaults, "GitHub named no author for this pull request, so the contributor terms cannot be judged."]
  if (insider) return listFaults
  if (author.type === "Bot")
    return repositoryBots.has(login)
      ? listFaults
      : [
          ...listFaults,
          `@${login} is a bot that is not this repository's own automation, and a bot cannot agree to the contributor terms.`,
        ]
  if (signed.has(own) || added.some((line) => line.toLowerCase() === own)) return listFaults
  return [
    ...listFaults,
    `@${login} has not agreed to the contributor terms. Read ${agreementFile}, then add the line "${login}" to ${signedFile} in this pull request and push.`,
  ]
}

export const mainTerms = (root) => {
  const signedPath = path.join(root, signedFile)
  return {
    state: JSON.parse(fs.readFileSync(path.join(root, "tooling/licence/licence.json"), "utf8")).contributorTerms,
    signed: signedLogins(fs.existsSync(signedPath) ? fs.readFileSync(signedPath, "utf8") : ""),
  }
}

export const agreementText = (holder) =>
  [
    "# AirDesign Individual Contributor License Agreement",
    "",
    `This agreement is between you and ${holder}, who holds the copyright to AirDesign (the "Licensor"). It is based on the Apache Software Foundation's Individual Contributor License Agreement, version 2.2, with the Licensor in the Foundation's place. It lets the Licensor license your Contributions under other terms too, such as the commercial licence sold beside AGPL-3.0. You keep the copyright to your work and every right to use it for any other purpose.`,
    "",
    `You agree by adding your GitHub login, on its own line, to \`${signedFile}\` in a pull request you open, before your first pull request is merged. That line and its commit are your signature.`,
    "",
    "You accept and agree to the following terms and conditions for Your Contributions (present and future) that you submit to the Licensor. Except for the license granted herein to the Licensor and recipients of software distributed by the Licensor, You reserve all right, title, and interest in and to Your Contributions.",
    "",
    '1. Definitions. "You" (or "Your") shall mean the copyright owner or legal entity authorized by the copyright owner that is making this Agreement with the Licensor. For legal entities, the entity making a Contribution and all other entities that control, are controlled by, or are under common control with that entity are considered to be a single Contributor. For the purposes of this definition, "control" means (i) the power, direct or indirect, to cause the direction or management of such entity, whether by contract or otherwise, or (ii) ownership of fifty percent (50%) or more of the outstanding shares, or (iii) beneficial ownership of such entity. "Contribution" shall mean any original work of authorship, including any modifications or additions to an existing work, that is intentionally submitted by You to the Licensor for inclusion in, or documentation of, AirDesign (the "Work"). For the purposes of this definition, "submitted" means any form of electronic, verbal, or written communication sent to the Licensor or its representatives, including but not limited to pull requests, issues and comments on the repository where the Work is kept, but excluding communication that is conspicuously marked or otherwise designated in writing by You as "Not a Contribution."',
    "",
    "2. Grant of Copyright License. Subject to the terms and conditions of this Agreement, You hereby grant to the Licensor and to recipients of software distributed by the Licensor a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable copyright license to reproduce, prepare derivative works of, publicly display, publicly perform, sublicense, and distribute Your Contributions and such derivative works, under any license terms, including proprietary and commercial terms.",
    "",
    "3. Grant of Patent License. Subject to the terms and conditions of this Agreement, You hereby grant to the Licensor and to recipients of software distributed by the Licensor a perpetual, worldwide, non-exclusive, no-charge, royalty-free, irrevocable (except as stated in this section) patent license to make, have made, use, offer to sell, sell, import, and otherwise transfer the Work, where such license applies only to those patent claims licensable by You that are necessarily infringed by Your Contribution(s) alone or by combination of Your Contribution(s) with the Work to which such Contribution(s) was submitted. If any entity institutes patent litigation against You or any other entity (including a cross-claim or counterclaim in a lawsuit) alleging that your Contribution, or the Work to which you have contributed, constitutes direct or contributory patent infringement, then any patent licenses granted to that entity under this Agreement for that Contribution or Work shall terminate as of the date such litigation is filed.",
    "",
    "4. You represent that you are legally entitled to grant the above license. If your employer(s) has rights to intellectual property that you create that includes your Contributions, you represent that you have received permission to make Contributions on behalf of that employer, or that your employer has waived such rights for your Contributions to the Licensor.",
    "",
    "5. You represent that each of Your Contributions is Your original creation (see section 7 for submissions on behalf of others). You represent that Your Contribution submissions include complete details of any third-party license or other restriction (including, but not limited to, related patents and trademarks) of which you are personally aware and which are associated with any part of Your Contributions.",
    "",
    '6. You are not expected to provide support for Your Contributions, except to the extent You desire to provide support. You may provide support for free, for a fee, or not at all. Unless required by applicable law or agreed to in writing, You provide Your Contributions on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied, including, without limitation, any warranties or conditions of TITLE, NON-INFRINGEMENT, MERCHANTABILITY, or FITNESS FOR A PARTICULAR PURPOSE.',
    "",
    '7. Should You wish to submit work that is not Your original creation, You may submit it to the Licensor separately from any Contribution, identifying the complete details of its source and of any license or other restriction (including, but not limited to, related patents, trademarks, and license agreements) of which you are personally aware, and conspicuously marking the work as "Submitted on behalf of a third-party: [named here]".',
    "",
    "8. You agree to notify the Licensor of any facts or circumstances of which you become aware that would make these representations inaccurate in any respect.",
    "",
  ].join("\n")
