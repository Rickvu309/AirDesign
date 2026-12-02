export const planDeviations: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  arrow: {
    "api-example": "Named Request and Response panels appear in reading order under the same operation.",
  },
  avatar: {
    conversation: "Each turn names its speaker or role, including in an anonymized conversation.",
    "decisions-needed": "The decider column names the person or body responsible.",
    kanban: "The owner appears by name on the work card.",
    "next-steps": "The owner label can name a person or a group.",
    "org-chart": "The role and person are named in the reporting boxes, and vacancies are labelled.",
    "owners-table": "Column headings name roles, teams or organisations and can also include a person's name.",
    "stakeholder-map": "Names identify people, groups or institutions. The boxes state their stance and influence.",
  },
  axis: {
    "dot-plot":
      "Dots share a floating value scale and print their exact values directly. The plot draws no axis or ticks.",
  },
  "axis-break": {
    mekko: "The scales show each full normalized whole. An axis break would misstate the areas.",
  },
  bar: {
    "budget-table": "Exact cells distinguish period amounts, subtotals and the grand total.",
    "error-bar-chart": "Points show the estimates and whiskers show their uncertainty.",
    "weighted-scoring": "Right-aligned scores and totals give exact comparisons on the declared scale.",
  },
  "big-number": {
    "cost-benefit": "An equals sign and a bold label set the net value apart on the common scale.",
    "summary-box": "One title and short points synthesize the finding.",
  },
  bracket: {
    "financial-table": "Rules, type weight and indentation identify subtotals and their detail lines.",
    "formula-breakdown": "A lead-in and aligned rows group the symbol definitions under the equation.",
    "stacked-column": "Each varying total is printed above its own stack, where it identifies that column.",
  },
  callout: {
    "formula-breakdown": "The definition repeats each symbol so the reader can find its meaning in the aligned rows.",
    venn: "The name inside each set or intersection identifies it directly.",
  },
  caption: {
    "picture-and-text": "The points beside the picture explain what it shows.",
  },
  card: {
    themes: "Theme findings and their evidence align in shared columns across the exhibit.",
    timeline: "A single rail holds the event markers and each event's text stays beside its marker.",
  },
  connector: {
    architecture:
      "The arrow on each labelled link gives the direction of the exchange and already joins the endpoints.",
    "entity-relationship":
      "The branch endpoints show both entities’ cardinalities and the stroke distinguishes identifying relationships.",
  },
  "difference-arrow": {
    column: "The exact values label each column and a reference line gives target context where needed.",
  },
  footnote: {
    disclaimer: "Each notice has a heading and stays prominent beside the text it qualifies.",
    references: "A numbered bibliography gives each work its own entry.",
  },
  gridline: {
    bar: "The exact end values and common zero give the reader the scale.",
    bubble: "The two labelled scales locate bubbles while their edges stay visible where they overlap.",
    column: "The exact values and common zero give the reader the scale.",
    "column-with-line": "Each measure can have its own unit, so a common grid would imply a shared scale.",
    "dot-plot": "Exact values at the dots and the line or arrow between them explain each comparison.",
    histogram: "Each bin prints its count and starts at the common zero.",
    mekko: "Group boundaries and direct share labels show how each stacked rectangle is divided.",
    "range-chart": "The tick labels, benchmark line and exact endpoints give the reader the scale.",
    scatter: "The two labelled scales and meaningful average lines give the reader position.",
    "stacked-column": "The shared zero, named segments and labelled totals give the comparisons.",
    "target-against-actual": "The common zero, exact actuals and target marks give the reading guides.",
    waterfall: "The step lines connect each bar to the next and show the running total.",
  },
  "growth-arrow": {
    column: "The categories can be unordered and the block compares their values.",
  },
  header: {
    table: "The column headings name each measure and its unit. A slide title can provide exhibit context.",
  },
  "heat-cell": {
    "sensitivity-table": "Exact results support comparison and a highlight identifies the base case.",
  },
  "icon-badge": {
    architecture: "The boxes name their type, technology and role. The key explains the diagram marks.",
    "do-and-dont": "The two headings name the sides across all the paired rows.",
    framework: "Each named box holds the finding for one element of the framework in the model's order.",
    "hub-and-spoke": "Equal named nodes show that the spokes have the same role.",
    "journey-map": "Phase headings, aligned lanes and a feeling scale carry the reading.",
    "myth-and-fact": "Side headings identify Myth and Fact and bold text draws attention to the correction.",
    pipeline: "Named processing stages and workload paths identify what happens at each stage.",
    "pros-and-cons": "The Pros and Cons headings name the two sides.",
    "text-columns": "Aligned headings and prose identify and organize the parallel sections.",
  },
  "key-value-pair": {
    persona: "The role and context introduce the persona, followed by named lists of goals and frustrations.",
  },
  "leader-line": {
    line: "Series names attach directly to the line ends and the gap label sits at its midpoint.",
    scatter: "Each selected point has its name directly beside it.",
  },
  legend: {
    "survival-curve": "Labels at the curve ends name the treatments. The legend is the fallback.",
    bar: "Grouped bars name the series beside the first group with room, and stacked bars name them inside a stack or beside the first or last stack. The legend is the fallback.",
    mekko: "The components are named directly in the first column with room. The legend is the fallback.",
    pictogram: "Captions beside the marks directly name the two outcomes.",
    "stacked-column":
      "The stack names its parts beside the last column when they fit. The legend is the fallback for shares.",
    waffle: "A single series named in the title needs no key. Multiple categories keep the key.",
    butterfly: "Each of the two mirrored halves is named directly.",
    column:
      "The first paired group names actual and reference marks directly when they fit. The legend is the fallback.",
    "column-with-line": "The two measures and their units are named directly at the series.",
    line: "Each line carries its name directly at the end.",
    "maturity-assessment": "The marks say Current and Target, and the columns name the levels.",
    pie: "Each slice is named directly, as pie-direct-names asks.",
    "range-chart": "Each interval names its method and basis directly.",
    scatter: "Accent highlights individually named points. The block has no colour-coded groups.",
  },
  "list-item": {
    "do-and-dont": "Each do and its matching don't share a row and a divider.",
    "message-with-support": "Each matching support card gives one short piece of evidence for the message.",
    profile: "Each fact has its own label and value.",
    "questions-and-answers": "Each concise answer sits beside its question.",
    "text-columns": "Each heading introduces a single note in prose.",
    "then-and-now": "Shared aspect rows align the generations and a Change row explains the difference.",
  },
  logo: {
    "case-card": "The heading can name the client or describe a confidential client in words.",
    contact: "The name, role and contact details identify each person.",
    "positioning-map": "A small dot locates each offering precisely and a text ID links it to its full name.",
  },
  "marker-number": {
    cycle: "Arrows show the order around the loop. The cycle can start at any step.",
    "decisions-needed": "The decision text identifies each independent ask. The rows have no ordinal priority.",
    "findings-and-implications": "Aligned rows and arrows show which implication belongs to each finding.",
    "process-flow": "Arrows establish one order and emphasis identifies the current step.",
    timeline: "Dates and milestones show the order on the rail.",
  },
  node: {
    "causal-loop": "Variables appear as plain names around the feedback arcs.",
  },
  "picture-mask": {
    "before-and-after": "Aligned text rows describe what each state was like for the same aspect.",
    "do-and-dont": "Each pair explains the fault and the fix in words.",
  },
  point: {
    "column-with-line": "Selected values label the line itself at their columns.",
    line: "The default series leave point markers off, as line-markers asks for regular data.",
    "risk-matrix": "Each risk ID sits in its assigned cell. Its position within that cell has no meaning.",
    "two-by-two": "Items belong to quadrants. Their positions within a quadrant have no meaning.",
  },
  "progress-bar": {
    "goal-tree": "Each sub-goal gives its own target, current value or status in words or numbers.",
  },
  quote: {
    "case-card": "The case gives a measured result. Qualitative evidence goes in the customer quote block.",
  },
  row: {
    "forest-plot": "The study name and its estimate share a baseline without a table rule.",
    "ranked-list": "The ranked bars align names and exact values without table rules.",
  },
  rule: {
    definition: "Type weight sets the term apart from its meaning.",
    principles: "Headings and spacing separate the principles.",
    statement: "Type weight and spacing distinguish the statement from any supporting text.",
    "text-columns": "The equal columns are separated by whitespace.",
    "worked-example": "Numbering, alignment and spacing distinguish the operations in the worked sequence.",
  },
  "status-mark": {
    "learning-objectives": "The objectives describe future outcomes that can be observed and assessed.",
    "owners-table": "Keyed letters show the roles each person or team holds in the task.",
    "plan-table": "An optional status column gives defined states in words.",
  },
  swatch: {
    "column-with-line": "Names beside the columns and line identify both measures.",
    "stacked-column": "Names beside the segments identify the parts directly in both amounts and percentages.",
  },
  tag: {
    calendar: "Each event appears as text in its date cell. The note names events whose dates are still open.",
    "card-grid": "Each card gives one example with a title and a short line of explanation.",
    "decision-tree": "Each path ends in its own named outcome.",
    flowchart: "Node shapes identify starts, decisions, steps and ends. The exits carry answer labels.",
    "lesson-plan": "The ordered rows say what happens during each activity and how long it takes.",
    "next-steps": "The owner and due date are written on each action. The block shows immediate steps.",
    pipeline: "The route labels name their workloads and emphasis identifies the stage in focus.",
    "plan-table": "An optional status column lets the author write the defined states directly in the cells.",
    "priority-buckets": "The bucket heading states the priority for every item under it.",
    "quiz-question": "A tick and the words Correct answer identify the answer in the optional answer key.",
    "rollout-map": "The label attached to each region names its phase and the key explains the phase colours.",
  },
  takeaway: {
    architecture: "An optional highlighted path draws attention to the exchange between named nodes.",
  },
  "threshold-label": {
    "survival-curve": "The chart uses regular probability ticks and identifies censor marks in its own key.",
  },
  "time-axis": {
    "lesson-plan": "The ordered rows give activity durations and the session total.",
  },
  "titled-box": {
    "before-and-after": "One heading names each state above all the matched rows.",
    "do-and-dont": "Shared side headings and aligned rows keep each do beside its matching don't.",
    hypothesis: "Shared columns align each claim with its test and status.",
    "problem-and-solution": "Two headings name the sides across all the aligned problem and solution pairs.",
  },
  track: {
    "maturity-assessment": "Named columns show discrete levels. A continuous rail would imply values between them.",
  },
  "value-label": {
    area: "The numeric scale gives the levels and the bands carry their names.",
    assumptions: "The assumption cell can give a figure with its unit or state a condition in words.",
    "box-plot": "The reader compares quartiles, medians and outliers on the shared scale.",
    "error-bar-chart": "The scale and whiskers give estimates and intervals. Sample sizes appear separately.",
    "survival-curve": "The probability scale gives the step levels and the risk table prints the counts.",
  },
}
