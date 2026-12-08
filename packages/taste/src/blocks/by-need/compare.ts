import { inNeed } from "../define-block.js"
import { beforeAndAfter } from "../compare/before-and-after/block.js"
import { benchmarkTable } from "../compare/benchmark-table/block.js"
import { comparison } from "../compare/comparison/block.js"
import { competitorGrid } from "../compare/competitor-grid/block.js"
import { costBenefit } from "../compare/cost-benefit/block.js"
import { doAndDont } from "../compare/do-and-dont/block.js"
import { featureMatrix } from "../compare/feature-matrix/block.js"
import { gapAnalysis } from "../compare/gap-analysis/block.js"
import { headToHead } from "../compare/head-to-head/block.js"
import { maturityAssessment } from "../compare/maturity-assessment/block.js"
import { migrationCurrentTarget } from "../compare/migration-current-target/block.js"
import { mythAndFact } from "../compare/myth-and-fact/block.js"
import { optionsTable } from "../compare/options-table/block.js"
import { peerStrip } from "../compare/peer-strip/block.js"
import { positioningMap } from "../compare/positioning-map/block.js"
import { priorityBuckets } from "../compare/priority-buckets/block.js"
import { prosAndCons } from "../compare/pros-and-cons/block.js"
import { rankingTable } from "../compare/ranking-table/block.js"
import { riskMatrix } from "../compare/risk-matrix/block.js"
import { scenarioComparison } from "../compare/scenario-comparison/block.js"
import { scorecard } from "../compare/scorecard/block.js"
import { spectrum } from "../compare/spectrum/block.js"
import { tenancyModel } from "../compare/tenancy-model/block.js"
import { testResult } from "../compare/test-result/block.js"
import { thenAndNow } from "../compare/then-and-now/block.js"
import { tiers } from "../compare/tiers/block.js"
import { tradeOffScale } from "../compare/trade-off-scale/block.js"
import { twoByTwo } from "../compare/two-by-two/block.js"
import { vendorShortlist } from "../compare/vendor-shortlist/block.js"
import { weightedScoring } from "../compare/weighted-scoring/block.js"

export const compare = inNeed("compare", [
  beforeAndAfter,
  benchmarkTable,
  comparison,
  competitorGrid,
  costBenefit,
  doAndDont,
  featureMatrix,
  gapAnalysis,
  headToHead,
  maturityAssessment,
  migrationCurrentTarget,
  mythAndFact,
  optionsTable,
  peerStrip,
  positioningMap,
  priorityBuckets,
  prosAndCons,
  rankingTable,
  riskMatrix,
  scenarioComparison,
  scorecard,
  spectrum,
  tenancyModel,
  testResult,
  thenAndNow,
  tiers,
  tradeOffScale,
  twoByTwo,
  vendorShortlist,
  weightedScoring,
])
