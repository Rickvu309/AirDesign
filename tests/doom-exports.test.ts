import { readFileSync } from "node:fs"
import path from "node:path"
import ts from "typescript-api"
import { expect, it } from "vitest"

const root = path.resolve(import.meta.dirname, "..")

const exportedNames = (file: string) => {
  const source = ts.createSourceFile(file, readFileSync(path.join(root, file), "utf8"), ts.ScriptTarget.Latest, true)
  return source.statements
    .flatMap((statement) =>
      ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)
        ? statement.exportClause.elements.map((element) => element.name.text)
        : [],
    )
    .sort()
}

it("hands other packs only the Doom names they import", () => {
  expect(exportedNames("packages/doom/src/index.ts")).toEqual(
    `AcceptedMedia Align9 Arrowhead Author Bake Bounds Box Clipboard Color ColorVar Copies Corners Direction Doom
    Draw Edit Effect End Expectation Face FaceNeeds FadeLevel FadeStep FontFace FontWidths Geometry Grown Hex ImageCrop ImagePaint
    Intent IntentEdit IntentRefusal IntentSession IntentWrites LandBy Landed Landing LayerPositions Layout
    LayoutProblem Matrix Measure MeasureLayout MeasureProbe MediaType Misbinding MissingGlyphs Natural Node NodeId
    NodeKind NodeType OrderKey Outline Paint Para Paragraphs PathSegment PictureProblem PixelSize PlacedBox PlaceholderVocabulary
    Placeholders PlacementRules Point Pressed ProblemRules PropName Props RedactName RedactText Redactable Refusal
    Replaced Resolved ResolvedEffect ResolvedFace ResolvedLine ResolvedPaint ResolvedRun Rev RevisionKey RunEdit Secrets Sides
    Site SlideContent SlideStart Span StaleBinding StartRules StrokeStyle Text TextPatch TextStyleName Theme
    ThemeProblem TreeNode TreeRefused TreeSlide UndoBy Undoable Undoing Undone VariableLayer Variables Write WriteKey
    accentContrast accentRatios acceptedMedia adjustDefaults applyEdit applyMatrix arrowhead artMatrix bakeLayout bakeTextLayers bindable
    boundValue brandColor bytesOf categoryOf channels charsByFace childrenOf cleanedMedia colorVariable contentAreaOf
    contrastRatio copiedMove countsOf coverCrop cropSides deckName deckNameFollows deckNode deckOf deckPictures deckTexts descendantsOf
    doomFaces doomFromTree duplicateWrites ellipsePath emptyDoom familyOf fitShift flows foldToJson fontFace fontSamples
    freedEnds graphemes hasDeck holdsLineEnd holdsText identityMatrix imageAssets inkBox inkDrawSize
    intentSession intentWrites intentsSchema invertMatrix isCardinality isLaidOut isLive isRefusal labelStyle land
    landEdit layerKind layoutProblems leaks leavingRoots limits lineArrowheads lineIcon liveClone liveRuns lockedIn
    lookFieldsOf lookNames lookWrite lostBy mayLeaveDeck measureWith measureWithLayout mediaAlpha mediaSize
    mediaTypeOf mediaTypes misbinding missingGlyphsIn moveToSlide namedColor noPlaceholders nodeId nodeKinds
    numberVariable oldVariableNames onDeck onTop orderKeyBetween outlineOf paintedFace
    paletteColorVars paraWrite paragraphAligns parentOf parseTheme pasteWrites pathFadeSteps pathSegments pictureFit pictureProblems
    placeArrowheads placeBox presetHolds presetOutline propOf props readColor readEdit readFold
    readIntent readLanded readLinkAddress readNodeId readRunEdit readRuns readStoredNode readableAccent redactDeck redactable
    refitBox refusalKinds reorderWrites replacedBy resolveColor resolveRoleTarget resolveSlide resolveVariables returningRoots
    rev revsToJson roundedRectPath routeDistance routeSpots runsToJson sameColor sameValue shapeNames siblingOrder siteSpot slideBackground
    slideClone slideGroups slideKeyText slideLayoutProblems slideOf slideStartWrites slideStarts slidesOf
    solveLayout spotAlong staleBindings storedFace strokeDash styleWrite svgToInk textArea textFont
    textFromMarkdown textLimits textLooks textToMarkdown themeVariables tinted titleSlideWrites touchedSlides undo
    unfittedBox uniformAlign uniformColor unmeasuredTexts viewOf wrapDegrees wrapRotation`.split(/\s+/),
  )
})

it("hands tests and the bench the Doom names only they import, behind @airdesign/doom/testing", () => {
  expect(exportedNames("packages/doom/src/testing/index.ts")).toEqual(
    `CorpusDeck IntentColor LogoFile Run Tree activeParts agentReadFixture board boardDeckIntents boxMatrix colorVars
    compileIntent compileIntents corpus defaults elementsOnDeck foldToJson freeLineEnds invert invertRun logoCorpus notesText placeSlide
    placement privacyCorpus seededDraw sharedFoldJson slideOf starts testTheme themeProblems variableCategories`.split(
      /\s+/,
    ),
  )
})
