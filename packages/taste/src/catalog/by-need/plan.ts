import { inNeed } from "../../families/kit/index.js"
import { thirtySixtyNinety } from "../../blocks/plan/thirty-sixty-ninety/block.js"
import { agenda } from "../../blocks/plan/agenda/block.js"
import { budgetTable } from "../../blocks/plan/budget-table/block.js"
import { calendar } from "../../blocks/plan/calendar/block.js"
import { checklist } from "../../blocks/plan/checklist/block.js"
import { criticalPath } from "../../blocks/plan/critical-path/block.js"
import { decisionsNeeded } from "../../blocks/plan/decisions-needed/block.js"
import { gantt } from "../../blocks/plan/gantt/block.js"
import { goalsAndMeasures } from "../../blocks/plan/goals-and-measures/block.js"
import { kanban } from "../../blocks/plan/kanban/block.js"
import { lessonPlan } from "../../blocks/plan/lesson-plan/block.js"
import { milestones } from "../../blocks/plan/milestones/block.js"
import { nextSteps } from "../../blocks/plan/next-steps/block.js"
import { nowNextLater } from "../../blocks/plan/now-next-later/block.js"
import { ownersTable } from "../../blocks/plan/owners-table/block.js"
import { phases } from "../../blocks/plan/phases/block.js"
import { planTable } from "../../blocks/plan/plan-table/block.js"
import { productList } from "../../blocks/plan/product-list/block.js"
import { progressTracker } from "../../blocks/plan/progress-tracker/block.js"
import { resourcePlan } from "../../blocks/plan/resource-plan/block.js"
import { riskRegister } from "../../blocks/plan/risk-register/block.js"
import { roadmap } from "../../blocks/plan/roadmap/block.js"
import { rolloutMap } from "../../blocks/plan/rollout-map/block.js"
import { timeline } from "../../blocks/plan/timeline/block.js"
import { useOfFunds } from "../../blocks/plan/use-of-funds/block.js"
import { workstreams } from "../../blocks/plan/workstreams/block.js"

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
  productList,
  progressTracker,
  resourcePlan,
  riskRegister,
  roadmap,
  rolloutMap,
  timeline,
  useOfFunds,
  workstreams,
])
