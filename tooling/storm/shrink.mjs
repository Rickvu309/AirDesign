export const shrinkTries = 1500

export const withoutTrailingZeros = (draws) => {
  let end = draws.length
  while (end > 0 && draws[end - 1] === 0) end -= 1
  return draws.slice(0, end)
}

export async function shrink({ run, failed, tries = shrinkTries }) {
  const same = (finding) =>
    finding?.rule === failed.finding.rule &&
    finding?.kind === failed.finding.kind &&
    finding?.field === failed.finding.field
  let best = {
    draws: withoutTrailingZeros(failed.draws),
    steps: failed.steps,
    actors: failed.actors,
    finding: failed.finding,
  }
  let used = 0
  const attempt = async (candidate) => {
    if (used >= tries) return false
    used += 1
    const outcome = await run(candidate)
    if (!same(outcome.finding)) return false
    best = { ...candidate, draws: withoutTrailingZeros(outcome.draws), finding: outcome.finding }
    return true
  }

  const dropActors = async () => {
    let dropped = false
    for (const actor of best.actors) {
      if (best.actors.length <= 1) break
      if (await attempt({ ...best, actors: best.actors.filter((each) => each !== actor) })) dropped = true
    }
    return dropped
  }

  const fewerSteps = async () => {
    let low = 1
    let high = best.steps
    const was = best.steps
    while (low < high && used < tries) {
      const middle = Math.floor((low + high) / 2)
      if (await attempt({ ...best, steps: middle })) high = middle
      else low = middle + 1
    }
    return best.steps < was
  }

  const fewerDraws = async () => {
    let removed = false
    for (let size = Math.max(1, Math.floor(best.draws.length / 2)); size >= 1 && used < tries;) {
      let progressed = false
      for (let at = 0; at < best.draws.length && used < tries;) {
        const draws = [...best.draws.slice(0, at), ...best.draws.slice(at + size)]
        if (await attempt({ ...best, draws })) progressed = true
        else at += size
      }
      removed ||= progressed
      if (!progressed) size = Math.floor(size / 2)
    }
    return removed
  }

  const zeroDraws = async () => {
    let zeroed = false
    for (let at = 0; at < best.draws.length && used < tries; at += 1) {
      if (best.draws[at] === 0) continue
      const draws = best.draws.with(at, 0)
      if (await attempt({ ...best, draws })) zeroed = true
    }
    return zeroed
  }

  for (let round = 0; round < 4 && used < tries; round += 1) {
    const moved = [await dropActors(), await fewerSteps(), await zeroDraws(), await fewerDraws()]
    if (!moved.includes(true)) break
  }
  return { ...best, tries: used }
}
