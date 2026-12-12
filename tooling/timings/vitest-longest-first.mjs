import path from "node:path"
import { BaseSequencer } from "vitest/node"
import { longestFirst } from "./longest-first.mjs"
import { unrecordedSeconds, weightedShares } from "./spec-seconds.mjs"
import { readUnitSeconds } from "../test-selection/unit-test-files.mjs"

const byRecordedTime = (root, files) => {
  const weigh = unrecordedSeconds(readUnitSeconds(root))
  const seconds = new Map(files.map((spec) => [spec, weigh(path.relative(root, spec.moduleId))]))
  const sorted = files.toSorted((a, b) => seconds.get(b) - seconds.get(a))
  return longestFirst(sorted, (spec) => seconds.get(spec))
}

export default class LongestFirst extends BaseSequencer {
  async shard(files) {
    const { root, shard } = this.ctx.config
    const bySpecFile = new Map(files.map((spec) => [path.relative(root, spec.moduleId), spec]))
    const { shares } = weightedShares({
      keys: [...bySpecFile.keys()],
      seconds: readUnitSeconds(root),
      total: shard.count,
    })
    return shares[shard.index - 1].map((key) => bySpecFile.get(key))
  }

  async sort(files) {
    const cached = (spec) => this.ctx.cache.getTestSpecificationResult(spec)
    if (!files.some(cached)) return byRecordedTime(this.ctx.config.root, files)
    return longestFirst(await super.sort(files), (spec) => cached(spec)?.duration)
  }
}
