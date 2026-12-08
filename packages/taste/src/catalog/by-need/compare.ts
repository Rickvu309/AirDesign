import { inNeed } from "../../families/kit/define-block.js"
import { beforeAndAfter } from "../../blocks/compare/before-and-after/block.js"
import { benchmarkTable } from "../../blocks/compare/benchmark-table/block.js"
import { comparison } from "../../blocks/compare/comparison/block.js"
import { competitorGrid } from "../../blocks/compare/competitor-grid/block.js"
import { costBenefit } from "../../blocks/compare/cost-benefit/block.js"
import { doAndDont } from "../../blocks/compare/do-and-dont/block.js"
import { featureMatrix } from "../../blocks/compare/feature-matrix/block.js"
import { gapAnalysis } from "../../blocks/compare/gap-analysis/block.js"
import { headToHead } from "../../blocks/compare/head-to-head/block.js"
import { maturityAssessment } from "../../blocks/compare/maturity-assessment/block.js"
import { migrationCurrentTarget } from "../../blocks/compare/migration-current-target/block.js"
import { mythAndFact } from "../../blocks/compare/myth-and-fact/block.js"
import { optionsTable } from "../../blocks/compare/options-table/block.js"
import { peerStrip } from "../../blocks/compare/peer-strip/block.js"
import { positioningMap } from "../../blocks/compare/positioning-map/block.js"
import { priorityBuckets } from "../../blocks/compare/priority-buckets/block.js"
import { prosAndCons } from "../../blocks/compare/pros-and-cons/block.js"
import { rankingTable } from "../../blocks/compare/ranking-table/block.js"
import { riskMatrix } from "../../blocks/compare/risk-matrix/block.js"
import { scenarioComparison } from "../../blocks/compare/scenario-comparison/block.js"
import { scorecard } from "../../blocks/compare/scorecard/block.js"
import { spectrum } from "../../blocks/compare/spectrum/block.js"
import { tenancyModel } from "../../blocks/compare/tenancy-model/block.js"
import { testResult } from "../../blocks/compare/test-result/block.js"
import { thenAndNow } from "../../blocks/compare/then-and-now/block.js"
import { tiers } from "../../blocks/compare/tiers/block.js"
import { tradeOffScale } from "../../blocks/compare/trade-off-scale/block.js"
import { twoByTwo } from "../../blocks/compare/two-by-two/block.js"
import { vendorShortlist } from "../../blocks/compare/vendor-shortlist/block.js"
import { weightedScoring } from "../../blocks/compare/weighted-scoring/block.js"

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
