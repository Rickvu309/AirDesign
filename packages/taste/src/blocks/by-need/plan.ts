import { inNeed } from "../define-block.js"
import { thirtySixtyNinety } from "../plan/thirty-sixty-ninety/block.js"
import { agenda } from "../plan/agenda/block.js"
import { budgetTable } from "../plan/budget-table/block.js"
import { calendar } from "../plan/calendar/block.js"
import { checklist } from "../plan/checklist/block.js"
import { criticalPath } from "../plan/critical-path/block.js"
import { decisionsNeeded } from "../plan/decisions-needed/block.js"
import { gantt } from "../plan/gantt/block.js"
import { goalsAndMeasures } from "../plan/goals-and-measures/block.js"
import { kanban } from "../plan/kanban/block.js"
import { lessonPlan } from "../plan/lesson-plan/block.js"
import { milestones } from "../plan/milestones/block.js"
import { nextSteps } from "../plan/next-steps/block.js"
import { nowNextLater } from "../plan/now-next-later/block.js"
import { ownersTable } from "../plan/owners-table/block.js"
import { phases } from "../plan/phases/block.js"
import { planTable } from "../plan/plan-table/block.js"
import { progressTracker } from "../plan/progress-tracker/block.js"
import { resourcePlan } from "../plan/resource-plan/block.js"
import { riskRegister } from "../plan/risk-register/block.js"
import { roadmap } from "../plan/roadmap/block.js"
import { rolloutMap } from "../plan/rollout-map/block.js"
import { timeline } from "../plan/timeline/block.js"
import { useOfFunds } from "../plan/use-of-funds/block.js"
import { workstreams } from "../plan/workstreams/block.js"

export const plan = inNeed("plan", [
  thirtySixtyNinety,
  agenda,
  budgetTable,
  calendar,
  checklist,
  criticalPath,
  decisionsNeeded,
  gantt,
  goalsAndMeasures,
  kanban,
  lessonPlan,
  milestones,
  nextSteps,
  nowNextLater,
  ownersTable,
  phases,
  planTable,
  progressTracker,
  resourcePlan,
  riskRegister,
  roadmap,
  rolloutMap,
  timeline,
  useOfFunds,
  workstreams,
])
