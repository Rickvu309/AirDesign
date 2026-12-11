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
    `AcceptedMedia Align9 Arrowhead Author Bake Bounds Box ByKind Clipboard Color ColorVar Copies DeckDefinitions DeckLook DeckValues
    Defaults Definition Direction Doom Draw Edit Effect End Expectation Face FaceNeeds FadeStep FontFace FontWidths
    Geometry Grown Hex ImageCrop ImagePaint InstanceFault Intent IntentEdit IntentRefusal IntentSession IntentWrites
    KeptProp LandBy Landed Layer LayerPositions Layout LayoutProblem ListedRun Matrix Measure MeasureLayout MeasureProbe MediaType
    MissingGlyphs Natural Node NodeId NodeKind NodeType OrderKey Outline Paint Para Paragraphs Parts PictureProblem
    PixelSize PlacedBox Placeholder PlaceholderVocabulary Placeholders PlacementRules Point Pressed ProblemRules PropName
    Props RedactName RedactText Redactable Refit Refusal Replaced Resolved ResolvedEffect ResolvedFace ResolvedLine
    ResolvedPaint ResolvedRun Rev RevisionKey Rgb RunEdit RunTurn Secrets Sides Site SlideContent Slot Span StartRules StrokeStyle
    TableGeometry TableKind Text TextPatch TextStyleName Theme ThemeProblem TreeNode TreeRefused TreeSlide UndoBy Undoable
    Undoing Undone VariableLayer Variables Write WriteKey acceptedMedia adjustDefaults applyEdit applyMatrix arrowhead
    artMatrix bakeLayout bakeTextLayers bindable blockMark blockRead boundValue bytesOf categoryOf cellOf channels charsByFace childrenOf
    cleanSvg colorVariable compileIntents completedEdit contentAreaOf contrastRatio copiedMove countsOf coverCrop cropSides deckBands deckName
    deckNameFollows deckNode deckOf deckParts deckPictures deckTexts definitionKey definitionLimits definitionWriteKey descendantsOf doomFaces doomFromTree
    duplicateWrites ellipsePath emptyDoom expand familyOf firstPiece fitShift fitsDeckValues flows foldToJson fontFace fontSamples freedEnds
    graphemes grownTree handOf hasDeck healWrites holdsLineEnd holdsText identityMatrix imageAssets inKindTable inkBox inkDrawSize intentSession
    intentWrites intentsSchema invertMatrix isCardinality isInstanceFault isLaidOut isLive isRefusal keptByHand labelStyle land
    landEdit layerKind layoutProblems leaks leavingRoots limits lineArrowheads lineIcon liveClone liveRuns lockedIn
    lookFieldsOf lookNames lookWrite lostBy mayLeaveDeck measureWith measureWithLayout mediaAlpha mediaSize mediaTypeOf
    mediaTypes misbinding missingGlyphsIn moveToSlide namedColor noPlaceholders nodeId nodeKinds numberVariable
    oldVariableNames onDeck onTop orderKeyBetween outlineOf ownsArt paintedFace paletteColorVars paraWrite paragraphAligns
    parentOf parseTheme pasteWrites pathFadeSteps pathSegments pictureFit pictureProblems placeArrowheads placeBox
    presetHolds presetOutline propOf props readColor readDefinition readDefinitionKey readEdit readFold readIntent readLanded
    readLinkAddress readNodeId readRunEdit readRunTurn readRuns readStoredNode reboundWrites redactDeck redactDeckSteps redactable redoRun refitBox refusalKinds
    reorderWrites replacedBy resolveColor resolveRoleTarget resolveSlide resolveSlideChecked resolveSlideSteps resolveVariables restyles returningRoots rev revsToJson
    roundedRectPath routeDistance routeSpots runsOf runsToJson sameColor sameValue shapeNames shapeProblems shownRaster siblingOrder siteSpot
    slideBackground slideClone slideGroups slideKeyText slideLayoutChecked slideLayoutProblems slideOf slideShape slidesOf solveLayout spotAlong
    staleBindings storedFace storedShape strokeDash styleWrite svgSignature svgToInk textArea textFont textFromMarkdown textLimits
    textLooks textToMarkdown themeProblems themeVariables tinted touchedSlides undo unfittedBox uniformAlign uniformColor
    unmarkedHandEdit unmeasuredTexts valueFault valueLimits viewOf withDeckValue wrapDegrees wrapRotation`.split(/\s+/),
  )
})

it("hands tests and the bench the Doom names only they import, behind @airdesign/doom/testing", () => {
  expect(exportedNames("packages/doom/src/testing/index.ts")).toEqual(
    `CorpusDeck IntentColor LogoFile Run Tree activeParts agentDeck agentReadFixture apply board
    boardDeckIntents boxMatrix build colorVars compileIntent compileIntents compiled content corpus defaults
    elementsOnDeck foldToJson freeLineEnds ids invert invertRun logoCorpus minter nameFromTitleWrites notesText placeSlide
    placement privacyCorpus seededDraw sharedFoldJson slideOf starts testTheme textHeight themeProblems variableCategories`.split(
      /\s+/,
    ),
  )
})
