import type { Layer } from "../layers.js"
import { agenda } from "./agenda.js"
import { architecture } from "./architecture.js"
import { area } from "./area.js"
import { assumptions } from "./assumptions.js"
import { bar } from "./bar.js"
import { butterfly } from "./butterfly.js"
import { benchmarkTable } from "./benchmark-table.js"
import { beforeAndAfter } from "./before-and-after.js"
import { bubble } from "./bubble.js"
import { calloutBox } from "./callout-box.js"
import { cardGrid } from "./card-grid.js"
import { caseCard } from "./case-card.js"
import { causeAndEffect } from "./cause-and-effect.js"
import { checklist } from "./checklist.js"
import { column } from "./column.js"
import { columnWithLine } from "./column-with-line.js"
import { comparison } from "./comparison.js"
import { competitorGrid } from "./competitor-grid.js"
import { compositionBar } from "./composition-bar.js"
import { concentricCircles } from "./concentric-circles.js"
import { contact } from "./contact.js"
import { costBenefit } from "./cost-benefit.js"
import { customerQuote } from "./customer-quote.js"
import { cycle } from "./cycle.js"
import { decisionTree } from "./decision-tree.js"
import { decisionsNeeded } from "./decisions-needed.js"
import { definition } from "./definition.js"
import { deviceShowcase } from "./device-showcase.js"
import { divergingBar } from "./diverging-bar.js"
import { doAndDont } from "./do-and-dont.js"
import { dotPlot } from "./dot-plot.js"
import { driverEquation } from "./driver-equation.js"
import { goalTree } from "./goal-tree.js"
import { featureMatrix } from "./feature-matrix.js"
import { heroPicture } from "./hero-picture.js"
import { findingsAndImplications } from "./findings-and-implications.js"
import { fishbone } from "./fishbone.js"
import { flowchart } from "./flowchart.js"
import { framework } from "./framework.js"
import { funnel } from "./funnel.js"
import { gantt } from "./gantt.js"
import { gauge } from "./gauge.js"
import { histogram } from "./histogram.js"
import { historyTimeline } from "./history-timeline.js"
import { howItWorks } from "./how-it-works.js"
import { hubAndSpoke } from "./hub-and-spoke.js"
import { hypothesis } from "./hypothesis.js"
import { iconGrid } from "./icon-grid.js"
import { issueTree } from "./issue-tree.js"
import { kanban } from "./kanban.js"
import { keyboardShortcuts } from "./keyboard-shortcuts.js"
import { kpi } from "./kpi.js"
import { kpiDashboard } from "./kpi-dashboard.js"
import { kpiWithTrend } from "./kpi-with-trend.js"
import { layers } from "./layers.js"
import { line } from "./line.js"
import { list } from "./list.js"
import { maturityLadder } from "./maturity-ladder.js"
import { messageWithSupport } from "./message-with-support.js"
import { milestones } from "./milestones.js"
import { mythAndFact } from "./myth-and-fact.js"
import { nextSteps } from "./next-steps.js"
import { nowNextLater } from "./now-next-later.js"
import { numberWithPicture } from "./number-with-picture.js"
import { optionsTable } from "./options-table.js"
import { orgChart } from "./org-chart.js"
import { phases } from "./phases.js"
import { pictureGrid } from "./picture-grid.js"
import { pie } from "./pie.js"
import { pictureAndText } from "./picture-and-text.js"
import { pictureWithCaption } from "./picture-with-caption.js"
import { planTable } from "./plan-table.js"
import { principles } from "./principles.js"
import { problemAndSolution } from "./problem-and-solution.js"
import { priorityBuckets } from "./priority-buckets.js"
import { processFlow } from "./process-flow.js"
import { profile } from "./profile.js"
import { questionsAndAnswers } from "./questions-and-answers.js"
import { question } from "./question.js"
import { progressBars } from "./progress-bars.js"
import { progressTracker } from "./progress-tracker.js"
import { prosAndCons } from "./pros-and-cons.js"
import { pyramid } from "./pyramid.js"
import { quoteWall } from "./quote-wall.js"
import { rankedList } from "./ranked-list.js"
import { rankingTable } from "./ranking-table.js"
import { recommendation } from "./recommendation.js"
import { roadmap } from "./roadmap.js"
import { scatter } from "./scatter.js"
import { scenarioComparison } from "./scenario-comparison.js"
import { scorecard } from "./scorecard.js"
import { screenshot } from "./screenshot.js"
import { situationComplicationResolution } from "./situation-complication-resolution.js"
import { shareBox } from "./share-box.js"
import { slope } from "./slope.js"
import { sparklineTable } from "./sparkline-table.js"
import { spectrum } from "./spectrum.js"
import { stackedColumn } from "./stacked-column.js"
import { stageGate } from "./stage-gate.js"
import { stakeholderMap } from "./stakeholder-map.js"
import { statement } from "./statement.js"
import { statStrip } from "./stat-strip.js"
import { swot } from "./swot.js"
import { swimlaneFlow } from "./swimlane-flow.js"
import { table } from "./table.js"
import { takeaways } from "./takeaways.js"
import { targetAgainstActual } from "./target-against-actual.js"
import { teamGrid } from "./team-grid.js"
import { textColumns } from "./text-columns.js"
import { theAsk } from "./the-ask.js"
import { themes } from "./themes.js"
import { thenAndNow } from "./then-and-now.js"
import { tiers } from "./tiers.js"
import { thirtySixtyNinety } from "./thirty-sixty-ninety.js"
import { timeline } from "./timeline.js"
import { treemap } from "./treemap.js"
import { twoByTwo } from "./two-by-two.js"
import { valueChain } from "./value-chain.js"
import { varianceChart } from "./variance-chart.js"
import { venn } from "./venn.js"
import { video } from "./video.js"
import { waterfall } from "./waterfall.js"
import { weightedScoring } from "./weighted-scoring.js"
import { workstreams } from "./workstreams.js"
import { budgetTable } from "./budget-table.js"
import { goalsAndMeasures } from "./goals-and-measures.js"
import { ownersTable } from "./owners-table.js"
import { riskRegister } from "./risk-register.js"

export type MeasureOf = (
  layers: readonly Layer[],
  slide: { readonly w: number; readonly h: number },
) => readonly number[]

export const measures: Readonly<Record<string, Readonly<Record<string, MeasureOf>>>> = {
  agenda,
  architecture,
  area,
  assumptions,
  bar,
  butterfly,
  "benchmark-table": benchmarkTable,
  "before-and-after": beforeAndAfter,
  bubble,
  "callout-box": calloutBox,
  "card-grid": cardGrid,
  "case-card": caseCard,
  "cause-and-effect": causeAndEffect,
  checklist,
  column,
  "column-with-line": columnWithLine,
  comparison,
  "competitor-grid": competitorGrid,
  "composition-bar": compositionBar,
  "concentric-circles": concentricCircles,
  contact,
  "cost-benefit": costBenefit,
  "customer-quote": customerQuote,
  cycle,
  "decision-tree": decisionTree,
  "decisions-needed": decisionsNeeded,
  definition,
  "device-showcase": deviceShowcase,
  "diverging-bar": divergingBar,
  "do-and-dont": doAndDont,
  "dot-plot": dotPlot,
  "driver-equation": driverEquation,
  "goal-tree": goalTree,
  "feature-matrix": featureMatrix,
  "hero-picture": heroPicture,
  "findings-and-implications": findingsAndImplications,
  fishbone,
  flowchart,
  framework,
  funnel,
  gantt,
  gauge,
  histogram,
  "history-timeline": historyTimeline,
  "how-it-works": howItWorks,
  "hub-and-spoke": hubAndSpoke,
  hypothesis,
  "icon-grid": iconGrid,
  "issue-tree": issueTree,
  kanban,
  "keyboard-shortcuts": keyboardShortcuts,
  kpi,
  "kpi-dashboard": kpiDashboard,
  "kpi-with-trend": kpiWithTrend,
  layers,
  line,
  list,
  "maturity-ladder": maturityLadder,
  "message-with-support": messageWithSupport,
  milestones,
  "myth-and-fact": mythAndFact,
  "next-steps": nextSteps,
  "now-next-later": nowNextLater,
  "number-with-picture": numberWithPicture,
  "options-table": optionsTable,
  "org-chart": orgChart,
  phases,
  pie,
  "picture-and-text": pictureAndText,
  "picture-grid": pictureGrid,
  "picture-with-caption": pictureWithCaption,
  "plan-table": planTable,
  principles,
  "priority-buckets": priorityBuckets,
  "problem-and-solution": problemAndSolution,
  "process-flow": processFlow,
  profile,
  "questions-and-answers": questionsAndAnswers,
  question,
  "progress-bars": progressBars,
  "progress-tracker": progressTracker,
  "pros-and-cons": prosAndCons,
  pyramid,
  "quote-wall": quoteWall,
  "ranked-list": rankedList,
  "ranking-table": rankingTable,
  recommendation,
  roadmap,
  scatter,
  "scenario-comparison": scenarioComparison,
  scorecard,
  screenshot,
  "situation-complication-resolution": situationComplicationResolution,
  "share-box": shareBox,
  slope,
  "sparkline-table": sparklineTable,
  spectrum,
  "stacked-column": stackedColumn,
  "stage-gate": stageGate,
  "stakeholder-map": stakeholderMap,
  statement,
  "stat-strip": statStrip,
  swot,
  "swimlane-flow": swimlaneFlow,
  table,
  takeaways,
  "target-against-actual": targetAgainstActual,
  "team-grid": teamGrid,
  "text-columns": textColumns,
  "the-ask": theAsk,
  themes,
  "then-and-now": thenAndNow,
  tiers,
  "30-60-90": thirtySixtyNinety,
  timeline,
  treemap,
  "two-by-two": twoByTwo,
  "value-chain": valueChain,
  "variance-chart": varianceChart,
  venn,
  video,
  waterfall,
  "weighted-scoring": weightedScoring,
  workstreams,
  "budget-table": budgetTable,
  "goals-and-measures": goalsAndMeasures,
  "owners-table": ownersTable,
  "risk-register": riskRegister,
}
