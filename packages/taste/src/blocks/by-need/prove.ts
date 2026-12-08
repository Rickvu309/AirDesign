import { inNeed } from "../define-block.js"
import { area } from "../prove/area/block.js"
import { bar } from "../prove/bar/block.js"
import { boxPlot } from "../prove/box-plot/block.js"
import { bubble } from "../prove/bubble/block.js"
import { bubbleMap } from "../prove/bubble-map/block.js"
import { bumpChart } from "../prove/bump-chart/block.js"
import { butterfly } from "../prove/butterfly/block.js"
import { calendarHeatMap } from "../prove/calendar-heat-map/block.js"
import { candlestick } from "../prove/candlestick/block.js"
import { cohortTable } from "../prove/cohort-table/block.js"
import { column } from "../prove/column/block.js"
import { columnWithLine } from "../prove/column-with-line/block.js"
import { compositionBar } from "../prove/composition-bar/block.js"
import { confusionMatrix } from "../prove/confusion-matrix/block.js"
import { controlChart } from "../prove/control-chart/block.js"
import { divergingBar } from "../prove/diverging-bar/block.js"
import { dotPlot } from "../prove/dot-plot/block.js"
import { errorBarChart } from "../prove/error-bar-chart/block.js"
import { fanChart } from "../prove/fan-chart/block.js"
import { financialTable } from "../prove/financial-table/block.js"
import { forestPlot } from "../prove/forest-plot/block.js"
import { gauge } from "../prove/gauge/block.js"
import { heatMap } from "../prove/heat-map/block.js"
import { histogram } from "../prove/histogram/block.js"
import { kpi } from "../prove/kpi/block.js"
import { kpiDashboard } from "../prove/kpi-dashboard/block.js"
import { kpiWithTrend } from "../prove/kpi-with-trend/block.js"
import { line } from "../prove/line/block.js"
import { mekko } from "../prove/mekko/block.js"
import { numberWithPicture } from "../prove/number-with-picture/block.js"
import { pareto } from "../prove/pareto/block.js"
import { pictogram } from "../prove/pictogram/block.js"
import { pie } from "../prove/pie/block.js"
import { progressBars } from "../prove/progress-bars/block.js"
import { radar } from "../prove/radar/block.js"
import { rangeChart } from "../prove/range-chart/block.js"
import { rankedList } from "../prove/ranked-list/block.js"
import { sankey } from "../prove/sankey/block.js"
import { scatter } from "../prove/scatter/block.js"
import { sensitivityTable } from "../prove/sensitivity-table/block.js"
import { shareBox } from "../prove/share-box/block.js"
import { slope } from "../prove/slope/block.js"
import { smallMultiples } from "../prove/small-multiples/block.js"
import { sparklineTable } from "../prove/sparkline-table/block.js"
import { stackedColumn } from "../prove/stacked-column/block.js"
import { statStrip } from "../prove/stat-strip/block.js"
import { survivalCurve } from "../prove/survival-curve/block.js"
import { table } from "../prove/table/block.js"
import { targetAgainstActual } from "../prove/target-against-actual/block.js"
import { tornado } from "../prove/tornado/block.js"
import { treemap } from "../prove/treemap/block.js"
import { valueMap } from "../prove/value-map/block.js"
import { varianceChart } from "../prove/variance-chart/block.js"
import { waffle } from "../prove/waffle/block.js"
import { waterfall } from "../prove/waterfall/block.js"

export const prove = inNeed("prove", [
  area,
  bar,
  boxPlot,
  bubble,
  bubbleMap,
  bumpChart,
  butterfly,
  calendarHeatMap,
  candlestick,
  cohortTable,
  column,
  columnWithLine,
  compositionBar,
  confusionMatrix,
  controlChart,
  divergingBar,
  dotPlot,
  errorBarChart,
  fanChart,
  financialTable,
  forestPlot,
  gauge,
  heatMap,
  histogram,
  kpi,
  kpiDashboard,
  kpiWithTrend,
  line,
  mekko,
  numberWithPicture,
  pareto,
  pictogram,
  pie,
  progressBars,
  radar,
  rangeChart,
  rankedList,
  sankey,
  scatter,
  sensitivityTable,
  shareBox,
  slope,
  smallMultiples,
  sparklineTable,
  stackedColumn,
  statStrip,
  survivalCurve,
  table,
  targetAgainstActual,
  tornado,
  treemap,
  valueMap,
  varianceChart,
  waffle,
  waterfall,
])
