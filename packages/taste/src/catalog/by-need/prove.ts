import { inNeed } from "../../families/kit/index.js"
import { area } from "../../blocks/prove/area/block.js"
import { bar } from "../../blocks/prove/bar/block.js"
import { boxPlot } from "../../blocks/prove/box-plot/block.js"
import { bubble } from "../../blocks/prove/bubble/block.js"
import { bubbleMap } from "../../blocks/prove/bubble-map/block.js"
import { bumpChart } from "../../blocks/prove/bump-chart/block.js"
import { butterfly } from "../../blocks/prove/butterfly/block.js"
import { calendarHeatMap } from "../../blocks/prove/calendar-heat-map/block.js"
import { candlestick } from "../../blocks/prove/candlestick/block.js"
import { cohortTable } from "../../blocks/prove/cohort-table/block.js"
import { column } from "../../blocks/prove/column/block.js"
import { columnWithLine } from "../../blocks/prove/column-with-line/block.js"
import { compositionBar } from "../../blocks/prove/composition-bar/block.js"
import { confusionMatrix } from "../../blocks/prove/confusion-matrix/block.js"
import { controlChart } from "../../blocks/prove/control-chart/block.js"
import { divergingBar } from "../../blocks/prove/diverging-bar/block.js"
import { dotPlot } from "../../blocks/prove/dot-plot/block.js"
import { errorBarChart } from "../../blocks/prove/error-bar-chart/block.js"
import { fanChart } from "../../blocks/prove/fan-chart/block.js"
import { financialTable } from "../../blocks/prove/financial-table/block.js"
import { forestPlot } from "../../blocks/prove/forest-plot/block.js"
import { gauge } from "../../blocks/prove/gauge/block.js"
import { headlineNumber } from "../../blocks/prove/headline-number/block.js"
import { heatMap } from "../../blocks/prove/heat-map/block.js"
import { histogram } from "../../blocks/prove/histogram/block.js"
import { kpi } from "../../blocks/prove/kpi/block.js"
import { kpiDashboard } from "../../blocks/prove/kpi-dashboard/block.js"
import { kpiWithTrend } from "../../blocks/prove/kpi-with-trend/block.js"
import { line } from "../../blocks/prove/line/block.js"
import { mekko } from "../../blocks/prove/mekko/block.js"
import { numberWithPicture } from "../../blocks/prove/number-with-picture/block.js"
import { pareto } from "../../blocks/prove/pareto/block.js"
import { pictogram } from "../../blocks/prove/pictogram/block.js"
import { pie } from "../../blocks/prove/pie/block.js"
import { progressBars } from "../../blocks/prove/progress-bars/block.js"
import { radar } from "../../blocks/prove/radar/block.js"
import { rangeChart } from "../../blocks/prove/range-chart/block.js"
import { rankedList } from "../../blocks/prove/ranked-list/block.js"
import { sankey } from "../../blocks/prove/sankey/block.js"
import { scatter } from "../../blocks/prove/scatter/block.js"
import { sensitivityTable } from "../../blocks/prove/sensitivity-table/block.js"
import { shareBox } from "../../blocks/prove/share-box/block.js"
import { slope } from "../../blocks/prove/slope/block.js"
import { smallMultiples } from "../../blocks/prove/small-multiples/block.js"
import { sparklineTable } from "../../blocks/prove/sparkline-table/block.js"
import { stackedColumn } from "../../blocks/prove/stacked-column/block.js"
import { statStrip } from "../../blocks/prove/stat-strip/block.js"
import { survivalCurve } from "../../blocks/prove/survival-curve/block.js"
import { table } from "../../blocks/prove/table/block.js"
import { targetAgainstActual } from "../../blocks/prove/target-against-actual/block.js"
import { tornado } from "../../blocks/prove/tornado/block.js"
import { treemap } from "../../blocks/prove/treemap/block.js"
import { valueMap } from "../../blocks/prove/value-map/block.js"
import { varianceChart } from "../../blocks/prove/variance-chart/block.js"
import { waffle } from "../../blocks/prove/waffle/block.js"
import { waterfall } from "../../blocks/prove/waterfall/block.js"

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
  headlineNumber,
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
