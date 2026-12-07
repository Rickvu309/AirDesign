export { type Direction, type Intent, type IntentRefusal, intentsSchema, lookNames, readIntent } from "./intent-read.js"
export { resolveRoleTarget } from "./intent-set.js"
export { type NodeKind, lookFieldsOf, nodeKinds } from "./kind-fields.js"
export { reorderWrites } from "./intent-reorder.js"
export { wrapDegrees, wrapRotation } from "./angle.js"
export {
  type Matrix,
  apply as applyMatrix,
  artMatrix,
  fitShift,
  identity as identityMatrix,
  invert as invertMatrix,
  unfittedBox,
} from "./matrix.js"
export { type Bounds, type Corners, type PlacedBox, placeBox } from "./place-slide.js"
export { refitBox } from "./refit-box.js"
export { pictureFit } from "./picture-fit.js"
export type { Natural } from "./intent-draft.js"
export { coverCrop, cropSides, type ImageCrop } from "./picture-crop.js"
export { slideKeyText } from "./slide-key.js"
export {
  type IntentEdit,
  type IntentSession,
  type IntentWrites,
  type Bake,
  intentSession,
  intentWrites,
} from "./intent-edit.js"
export type { ThemeProblem } from "./theme-problems.js"
export {
  type LayoutProblem,
  type MissingGlyphs,
  type ProblemRules,
  layoutProblems,
  missingGlyphsIn,
  slideLayoutProblems,
  touchedSlides,
  unmeasuredTexts,
} from "./layout-problems.js"
export { type PictureProblem, pictureProblems } from "./picture-problems.js"
export { kindOf as layerKind } from "./layer-kind.js"
export { lineIcon, uniformAlign, uniformColor } from "./intent-look.js"
export { applyEdit, countsOf, hasDeck, landEdit } from "./apply-edit.js"
export { foldToJson, readFold, readLanded, readRuns, readStoredNode, revsToJson, runsToJson } from "./fold-json.js"
export { type End, type Geometry, lineArrowheads } from "./geometry.js"
export { type NodeId, type Rev, nodeId, readNodeId, rev } from "./ids.js"
export { sameValue } from "./changing-writes.js"
export { type LandBy, type Landing, land } from "./land.js"
export { type Pressed, type Undoable, type UndoBy, type Undoing, undo } from "./undo.js"
export { type Replaced, type RunEdit, type Undone, readRunEdit, replacedBy } from "./invert-run.js"
export type { Align9, Layout } from "./layout.js"
export type { Color, ColorVar, Effect, Hex, ImagePaint, Paint, Sides, StrokeStyle } from "./paint.js"
export { paletteColorVars } from "./paint.js"
export { type NodeType, type PropName, type Props, type WriteKey, props } from "./props.js"
export { textFromMarkdown, textToMarkdown } from "./markdown.js"
export { readEdit } from "./read-write.js"
export { type Expectation, type Refusal, isRefusal, refusalKinds } from "./refusal.js"
export {
  type Author,
  type Edit,
  type Landed,
  type Node,
  type Doom,
  type RevisionKey,
  type Write,
  emptyDoom,
} from "./doom.js"
export type { Para, Span, Text, TextStyleName } from "./text.js"
export { paragraphAligns, textLimits } from "./text.js"
export { type TextPatch, lookWrite, paraWrite, styleWrite } from "./text-writes.js"
export type { Theme } from "./theme.js"
export { onTop, viewOf } from "./view-of.js"
export { channels, contrastRatio, namedColor, readColor, resolveColor, sameColor, tinted } from "./color.js"
export {
  type Measure,
  type MeasureLayout,
  type MeasureProbe,
  charsByFace,
  measureWith,
  measureWithLayout,
  textLooks,
} from "./measure.js"
export { solveLayout } from "./solve-layout.js"
export { fontSamples, graphemes } from "./graphemes.js"
export { bakeLayout, bakeTextLayers } from "./bake-layout.js"
export type {
  Box,
  Point,
  Resolved,
  ResolvedEffect,
  ResolvedFace,
  ResolvedLine,
  ResolvedPaint,
  ResolvedRun,
} from "./resolved.js"
export { resolveSlide, slideBackground } from "./resolve-slide.js"
export { type Outline, ellipsePath, outlineOf, roundedRectPath } from "./outline.js"
export { type FadeLevel, type FadeStep, pathFadeSteps } from "./path-fades.js"
export { type PathSegment, pathSegments } from "./path-segments.js"
export {
  type Site,
  adjustDefaults,
  presetHolds,
  presetOutline,
  shapeNames,
  siteSpot,
  textArea,
} from "./preset-geometry.js"
export { readLinkAddress } from "./link.js"
export { routeDistance, routeSpots } from "./line-ends.js"
export { labelStyle, spotAlong } from "./line-label.js"
export { freedEnds, lostBy, mayLeaveDeck } from "./freed-line-ends.js"
export { leavingRoots, returningRoots } from "./lost-ends.js"
export { holdsLineEnd } from "./line-end-holder.js"
export { parseTheme, textFont } from "./theme.js"
export {
  type VariableLayer,
  type Misbinding,
  type Variables,
  bindable,
  boundValue,
  categoryOf,
  colorVariable,
  misbinding,
  numberVariable,
  oldVariableNames,
  resolveVariables,
  themeVariables,
} from "./variables.js"
export { type StaleBinding, staleBindings } from "./bound.js"
export { type Grown, type TreeNode, TreeRefused, type TreeSlide, doomFromTree } from "./doom-tree.js"
export { deckName, deckOf } from "./deck-of.js"
export { deckPictures, imageAssets, liveClone, slideClone } from "./live-clone.js"
export {
  childrenOf,
  deckNode,
  descendantsOf,
  flows,
  holdsText,
  isLaidOut,
  isLive,
  lockedIn,
  onDeck,
  parentOf,
  propOf,
  siblingOrder,
  slideOf,
  slidesOf,
} from "./doom-walk.js"
export { liveRuns } from "./live-runs.js"
export { type Face, type FaceNeeds, doomFaces } from "./text-faces.js"
export { contentAreaOf } from "./intent-place.js"
export type { PlacementRules } from "./placement-rules.js"
export type { SlideContent, StartRules } from "./start-rules.js"
export { titleSlideWrites } from "./slide-placeholders.js"
export { type SlideStart, slideStartWrites, slideStarts } from "./slide-starts.js"
export { deckNameFollows } from "./deck-name-from-title.js"
export { bytesOf, limits } from "./limits.js"
export {
  type AcceptedMedia,
  type MediaType,
  type PixelSize,
  acceptedMedia,
  cleanedMedia,
  mediaAlpha,
  mediaSize,
  mediaTypeOf,
  mediaTypes,
} from "./media-bytes.js"
export { inkBox, inkDrawSize } from "./ink-box.js"
export { accentContrast, accentRatios, brandColor, readableAccent } from "./brand-color.js"
export { svgToInk } from "./svg-clean.js"
export { type FontFace, type FontWidths, fontFace } from "./line-breaks.js"
export { familyOf, paintedFace, storedFace } from "./painted-face.js"
export { type OrderKey, orderKeyBetween } from "./order-key.js"
export { slideGroups } from "./slide-placement.js"
export { type Clipboard, type Copies, copiedMove, duplicateWrites, pasteWrites } from "./copy-writes.js"
export { moveToSlide } from "./move-to-slide.js"
export type { LayerPositions } from "./standing-layers.js"

export { deckTexts } from "./deck-of.js"

export { strokeDash } from "./stroke-dash.js"
export { arrowhead, isCardinality, type Arrowhead } from "./arrowhead.js"
export { placeArrowheads } from "./layout-arrowheads.js"
export {
  type Paragraphs,
  type Placeholders,
  type RedactName,
  type Redactable,
  type RedactText,
  noPlaceholders,
  redactDeck,
  redactable,
} from "./redact-deck.js"
export { type Draw, type PlaceholderVocabulary } from "./placeholder-words.js"
export { type Secrets, leaks } from "./redact-secrets.js"
