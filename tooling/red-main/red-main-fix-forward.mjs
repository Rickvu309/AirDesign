import { rerunHint, runUrl } from "./red-main-revert-report.mjs"

export const fixForward = ({ repository, io, decision, event, say }) => {
  if (decision.run.id !== event.id) return say(`main is still red from ${decision.target}: fix forward`)
  const culprits = io.gh(["api", `repos/${repository}/commits/${decision.target}/pulls`, "--jq", "[.[] | {number}]"])
  const [culprit] = culprits.status === 0 ? JSON.parse(culprits.stdout || "[]") : []
  const from = `${decision.target}${culprit === undefined ? "" : ` from #${culprit.number}`}`
  io.redMain(
    `ci failed on main in run ${runUrl(repository, decision.run.id)}, only in old styles that a pull request does not sweep. The first red commit is ${from}. Its pull request ran House and Midnight and passed, so the bot reverts nothing: fix forward. Deploy holds the last green commit until main is green.${rerunHint(decision)}`,
  )
  return { failed: false }
}
