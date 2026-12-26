export { BlockPropertyError, blockNoteCodes, callBudgetsFrom, CallBudgetError } from "./tree/index.js"
export { blockNotes, type BlockAdvisory } from "./noted-blocks.js"
export {
  block,
  blockOf,
  blocks,
  drawingAt,
  keptDrawing,
  growthOf,
  castOf,
  nearestOf,
  picturesOf,
  propsAt,
  rebuildOf,
  roomOfLayer,
  sketchAt,
  spareOf,
} from "./catalog/index.js"
export { cubesDrawn } from "./cubes-drawn.js"
export type { Sketch } from "./families/kit/index.js"
export { shape, shapes } from "./shapes.js"
export { floorPlan } from "./floor-plan.js"
export { pens } from "./families/ink/index.js"
export { assignPeep } from "./families/peeps/index.js"
export { slideLineProblems as lineProblems } from "./catalog/slide-line-problems.js"
export type { Need } from "./variables/index.js"
export { findKinds, type FindKind, findScored as hitsOf, guideCall, shownOf, weakOf } from "./catalog/find.js"
export { guide, guides } from "./guides.js"
export { balancedLogos } from "./logo-balance.js"
export { brandProblems, type BrandProblem } from "./brand-problems.js"
export { figureProblems, type FigureProblem } from "./figure-problems.js"
export { soundProblems } from "./sound-problems.js"
export { balloonProblems, type PanelProblem } from "./balloon-problems.js"
export { importModel as modelOf, type ModelFormat, modelFormats } from "./families/models/index.js"
export {
  keepStoredMesh,
  shelvedMeshes,
  storedMeshesIn,
  storedModelsIn,
  storeModels,
  studioPrints,
  waitingMeshesOf,
} from "./families/figures/index.js"
export { staleNumbers, type StaleNumber } from "./stale-numbers.js"
export { numbersApart, totalsApart } from "./printed-numbers.js"
export { iconProblems, type IconProblem } from "./icon-problems.js"
export { placeholderProblems, starterWords, type PlaceholderProblem } from "./placeholder-problems.js"
export { accentBars, type AccentBar } from "./accent-bars.js"
export { headlineProblems } from "./headline-problems.js"
export {
  filmCamera,
  filmCameras,
  filmFaces,
  filmInk,
  filmMusic,
  filmSets,
  filmSounds,
  paintedPhoto,
  placeBehind,
  readPhoto,
  photoBehind,
  photoColors,
} from "./film-look.js"
export { valuesNote } from "./values-note.js"
export { markProblems, type MarkProblem } from "./mark-problems.js"
export { bare, figureWords, joined, quote, say, verbatim, type Said } from "./tree/index.js"
export type { LineProblem } from "./line-problems.js"
export { newTextSize } from "./new-text-size.js"
export { piece, pieces } from "./pieces.js"
export { placedPictures } from "./placed-pictures.js"
export { placementRules } from "./placement-rules.js"
export { fitAt, leastFit, redrawBlocks, refitBlocks } from "./refit-blocks.js"
export { restyleSteps } from "./restyled-blocks.js"
export { problemRules, problemRulesOf } from "./problem-rules.js"
export { startContent } from "./start-content.js"
export { startRules } from "./start-rules.js"
export {
  newDeckTheme,
  offeredStyles,
  style,
  baseStyleOf,
  type Style,
  styleOf,
  styleText,
  styles,
} from "./variables/index.js"
export { type Format, fitMeasure, formats, paperOf, productFormats, variablesOf } from "./variables/index.js"
export { placeholderWords } from "./placeholder-words.js"
export { accentContrast, accentRatios, brandColor, readableAccent } from "./templates/brand-color.js"
export { titleSlideWrites } from "./templates/slide-placeholders.js"
export { type SlideStart, productStarts, slideStartWrites, slideStarts } from "./templates/slide-starts.js"
