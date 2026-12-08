import { readJson } from "./files.mjs"

function signTest(wins, losses) {
  const n = wins + losses
  if (n === 0) return null
  let term = 2 ** -n
  let tail = term
  for (let k = 1; k <= Math.min(wins, losses); k += 1) {
    term *= (n - k + 1) / k
    tail += term
  }
  return Math.min(1, tail * 2)
}

function record(outcomes) {
  const wins = outcomes.filter((outcome) => outcome === 0).length
  const losses = outcomes.filter((outcome) => outcome === 1).length
  const ties = outcomes.length - wins - losses
  return { wins, losses, ties, p: signTest(wins, losses) }
}

function packetVerdicts(key, verdicts, parse, selected = () => true) {
  const expected = new Map(
    key.packets.flatMap(({ packet, pairs }) =>
      pairs.filter(selected).map((pair) => [`${packet}:${pair.pair}`, { ...pair, packet }]),
    ),
  )
  const checked = new Set()
  const rated = verdicts.map(({ packet, pair, ...answer }) => {
    const name = `${packet}:${pair}`
    const entry = expected.get(name)
    if (entry === undefined || checked.has(name)) throw new Error(`Unknown or duplicate verdict ${name}`)
    checked.add(name)
    return { ...entry, result: parse(entry, answer) }
  })
  return { rated, missing: [...expected.keys()].filter((id) => !checked.has(id)) }
}

export function tally(key, verdicts, titles) {
  const preference = packetVerdicts(key, verdicts, (pair, { choice }) => {
    if (choice === "left" || choice === "right") return pair[choice]
    if (choice === "tie") return "tie"
    throw new Error(`${pair.pair}: choose left, right or tie`)
  })
  const byPacket = Object.fromEntries(
    key.packets.map(({ packet }) => [
      packet,
      record(preference.rated.filter((vote) => vote.packet === packet).map((vote) => vote.result)),
    ]),
  )
  const byPair = Map.groupBy(preference.rated, ({ pair }) => pair)
  const both = [...byPair.values()].filter((votes) => votes.length === key.packets.length)
  const consensus = both.map((votes) =>
    votes.every((vote) => vote.result === votes[0].result) ? votes[0].result : "tie",
  )
  const report = {
    armOrder: key.arms,
    D2: {
      byPacket,
      consensus: record(consensus),
      disagreements: both.filter((votes) => votes[0].result !== votes[1].result).length,
      missing: preference.missing,
    },
  }
  if (titles === undefined) return report
  const judged = packetVerdicts(
    key,
    titles,
    (pair, answer) => {
      const count = (side) => {
        const list = answer[side]
        const total = pair.slideCounts[pair[side]]
        if (
          !Array.isArray(list) ||
          new Set(list).size !== list.length ||
          list.some((n) => !Number.isInteger(n) || n < 1 || n > total)
        ) {
          throw new Error(`${pair.pair} ${side}: expected distinct slide numbers from 1 to ${total}`)
        }
        return { arm: pair[side], passed: list.length, total }
      }
      return [count("left"), count("right")]
    },
    ({ brief }) => ["warehouse-review", "support-capacity"].includes(brief),
  )
  report.D3 = {
    byPacket: Object.fromEntries(
      key.packets.map(({ packet }) => [
        packet,
        key.arms.map((_, arm) => {
          const counts = judged.rated
            .filter((vote) => vote.packet === packet)
            .flatMap((vote) => vote.result)
            .filter((count) => count.arm === arm)
          const passed = counts.reduce((sum, count) => sum + count.passed, 0)
          const total = counts.reduce((sum, count) => sum + count.total, 0)
          return { passed, total, share: total > 0 ? passed / total : null }
        }),
      ]),
    ),
    missing: judged.missing,
  }
  return report
}

export function tallyFiles(key, verdicts, titles) {
  return tally(readJson(key), readJson(verdicts), titles === undefined ? undefined : readJson(titles))
}
