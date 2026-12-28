export { refusalCopy } from "./refusal-words.js"
export { airaAskTool, readAiraQuestion, type AiraQuestion } from "./aira-ask.js"
export { airaPlanTool, readAiraPlan, readAiraRun, type Run, type RunRow, type RunRowState } from "./aira-plan.js"
export {
  airaBodyCap,
  airaFileCap,
  airaFilenameCap,
  airaInputBytes,
  airaMessageCap,
  airaContinueRequest,
  keptHeader,
  requestAtHeader,
  airaNotePrefix,
  airaSourceBytes,
  airaTargetPrefix,
  airaTextCap,
  airaWordBytes,
  airaChatScreenshotBytes,
  airaChatScreenshotCap,
  airaScreenshotBytes,
  airaScreenshotCap,
  screenshotLeftOut,
  screenshotNotFitted,
  fitsScreenshots,
  airaTools,
  screenshotTokenCeiling,
  screenshotsIn,
  sourceBytes,
  readStop,
  readTurn,
  sentWithoutScreenshots,
  withoutScreenshots,
  type AiraRunContext,
  type ModelMessage,
  type ModelInput,
  type ResultBlock,
  type SourceBlock,
  type ModelTool,
  type ReplyBlock,
  type ToolAnswer,
  type ToolCall,
} from "./aira-turn.js"
export { christmasAt, christmasEnds, christmasPlace, type Christmas } from "./christmas.js"
export { feedbackRoute, type Feedback, type FeedbackResult } from "./feedback.js"
export { browserApiPaths } from "./browser-api-paths.js"
export { intercomTokenRoute, readIntercomToken } from "./intercom.js"
export { crashRoute, crashStackLimit, type CrashReport } from "./crash.js"
export { catalog, projectTools, toolInputSchema, type AgentOp } from "./catalog.js"
export { readAccountName, accountNameLimit } from "./account-name.js"
export { readCreateDeck } from "./create-wire.js"
export {
  agentTemplateLimits,
  readTemplateAsk,
  readTemplatesAsk,
  type AgentTemplateScope,
} from "./template-script-wire.js"
export { readShareAsk, shareAskFields, type ShareAsk, type ShareVerb } from "./share-script-wire.js"
export { fileWords, productNouns, spokenNouns } from "./product-nouns.js"
export {
  type FileFormat,
  type FormatOf,
  offeredProducts,
  readableFrom,
  readableProducts,
  productDefaults,
} from "./products.js"
export { isSlideFormat, readSlideFormat, slideFormats, type SlideFormat } from "./slide-format.js"
export { readDeckName } from "./deck-name.js"
export { exportBaseName, exportFormats, isExportFormat, pngName, pngSize, type ExportFormat } from "./export-file.js"

export { iconNames } from "./icon-names.js"
export { designAddress, designImage } from "./design-image.js"
export { dataImage, imageUploadPath, imageUploadUrl, webImage } from "./image-address.js"
export {
  brandImage,
  brandQuery,
  logoRoutes,
  type SitePicture,
  type BrandQuery,
  type LogoCandidate,
  type LogoMiss,
  type LogoSource,
} from "./logo-wire.js"

export { storableText } from "./storable-text.js"
export type { ScreenPart, ScreenParts, SwappedScreen } from "./screen-wire.js"
export { photoSizeFor, photoSizes, photoViewPath, readPhotoSize, type PhotoSize } from "./photo-size.js"
export {
  deckRoutes,
  deckExportRoute,
  deckPaths,
  oauthPaths,
  signInElsewherePath,
  frontRoute,
  signInRoutes,
  signInPaths,
  signOutRoutes,
  accountRoutes,
  airaRoutes,
  countryHeader,
  forwardSecretHeader,
  visitorAddressHeader,
  signOutPaths,
  waitlistRoutes,
  waitlistPaths,
} from "./deck-routes.js"
export { mediaRoutes, mediaViewPath, mediaViewRoute, type EditRefusal, type WireRefusal } from "./media-routes.js"
export { oauthRoutes } from "./oauth-routes.js"
export {
  clientFormat,
  deckFormat,
  formatHeader,
  formatHeaders,
  olderClient,
  stampFormat,
  stampedFormat,
  type Newer,
} from "./deck-format.js"
export { newerBuild, reloadHeader, reloadStamp } from "./reload-stamp.js"
export {
  askedOncesLimit,
  heldNodesLimit,
  screenshotsWantedMilliseconds,
  doomRoutes,
  viewMedia,
  viewTools,
  type DoomCaught,
  type DoomRan,
  type DoomUndoneTurn,
  type DoomRunTimes,
  runTimesLimit,
  type DoomLanded,
  type DoomOpened,
  type DoomScreenshotsKept,
  type DoomRefusal,
  type TabSelection,
} from "./doom-wire.js"
export { landInTurn, nextEditsLimit, type NextEdit } from "./next-edits.js"
export {
  readApprovalRequest,
  readBearer,
  readClientMetadata,
  readClientRequest,
  readCode,
  readDeckId,
  readEmail,
  readGrantId,
  readHost,
  readLinkToken,
  readLeaveToken,
  readNamedDeck,
  readNoFields,
  readRevokeRequest,
  readRun,
  readAccountCookie,
  readSignInCookie,
  readSessionCookie,
  readTokenRequest,
  accountCookieName,
  sessionCookieName,
  signInCookieName,
  type DeckId,
  type FormPairs,
  type TokenRequest,
} from "./wire.js"
export {
  autoLightMost,
  photoForms,
  photoShadowName,
  readPhotoRecipe,
  type PhotoMark,
  type PhotoRecipe,
} from "./photo-recipe.js"
export { readStoredPicture, storedPicture, type StoredPicture } from "./stored-picture.js"

export {
  creatorRoutes,
  guestCardPath,
  guestCardPicturePath,
  guestFoldPath,
  guestMediaPath,
  guestRoutes,
  presentFoldPath,
  presentMediaPath,
  presentPagePath,
  presentRoutes,
  shareRoutes,
  templateLimits,
  templateMediaPath,
  templateMediaRoute,
  templateRoutes,
  type TemplateScope,
  type TemplateSummary,
  type TemplateVisibility,
} from "./share-wire.js"
export { readExecute, summaryMost } from "./execute-wire.js"
export { readAppState } from "./read-wire.js"
export {
  screenshotBytes,
  screenshotType,
  screenshotWidths,
  sheetBytes,
  type ScreenshotArea,
  type ScreenshotView,
  type SlideScreenshots,
} from "./slide-screenshots-wire.js"
export { type ShotMoment, type StandingBox } from "./shot-stands.js"

export { mcpRoutes, oauthAuthorizePath, onceMeta, pendingFontsMeta, readOnce } from "./mcp-routes.js"
export { person } from "./person-ask.js"
export { installLinesOf, installPagePath, mcpAddressOf } from "./mcp-install.js"

export { fallbackFont, fontRoutes, resolveFont, servedFontName } from "@airdesign/fonts"

export {
  creditsRoutes,
  mostAddedCents,
  noteLength,
  resetCents,
  readCredits,
  readCreditReset,
  readAutoReset,
  type Credits,
} from "./credits-routes.js"
export {
  adminRoutes,
  adminSources,
  adminStages,
  type AdminBar,
  type AdminFigure,
  readAdminOverview,
  readAdminPeople,
  readAdminPerson,
  type AdminConversations,
  type AdminNeed,
  type AdminOverview,
  type AdminPersonNeeds,
  type AdminPeople,
  type AdminPerson,
  type AdminPersonView,
  type AdminProduct,
  type AdminSentryIssues,
  type AdminShipping,
  type AdminStage,
  type AdminVisits,
} from "./admin-routes.js"
export {
  adminServiceRoute,
  readOverviewService,
  readPersonService,
  type AdminAgentAnswer,
  type AdminLinkedFeedback,
  type AdminOverviewAnswer,
  type AdminOverviewServices,
  type AdminPersonAnswer,
  type AdminPersonServices,
  type AdminServiceAsk,
} from "./admin-service.js"
export { readAdminAira, type AdminAira } from "./admin-aira.js"
export type { AdminReason, AdminSource } from "./admin-source.js"
export {
  adminDelayDays,
  adminHealthServices,
  readAdminHealth,
  readHealthService,
  type AdminHealth,
  type AdminHealthAnswer,
  type AdminHealthServices,
} from "./admin-health.js"
export {
  adminStorageRoute,
  readAdminStorage,
  readStorageSignals,
  type AdminStorage,
  type AdminStorageAnswer,
  type AdminStorageData,
  type AdminStorageSignals,
} from "./admin-storage.js"
export {
  readAdminAgents,
  readAgentsService,
  type AdminAgents,
  type AdminAgentsAnswer,
  type AdminAgentUse,
} from "./admin-agents.js"
export { adminPaths } from "./admin-paths.js"
export { adminReturnWeeks, type AdminReturnRow, type AdminReturning } from "./admin-returning.js"
export { adminDefaultPeriod, adminPeriods, type AdminPeriod } from "./admin-period.js"
export {
  adminWaitlists,
  readAdminWaitlist,
  type AdminWaiting,
  type AdminWaitingRow,
  type AdminWaitlist,
} from "./admin-waitlist.js"
export {
  joinTimeline,
  timelineDays,
  timelineLimit,
  type AdminTimeline,
  type AdminTimelineEntry,
} from "./admin-timeline.js"
export {
  adminCreditRoutes,
  readAdminCredits,
  type AdminCreditAnswer,
  type AdminCreditEntry,
  type AdminCredits,
} from "./admin-credits.js"
export {
  adminFeedbackChange,
  readAdminFeedback,
  readAdminFeedbackAnswer,
  type AdminFeedback,
  type AdminFeedbackAnswer,
  type AdminFeedbackItem,
} from "./admin-feedback.js"
export { readAdminChanges, type AdminChange, type AdminChanges } from "./admin-changes.js"
export { adminFeedbackFields, readAdminFeedbackAsk, type AdminFeedbackAsk } from "./admin-feedback-ask.js"
export { adminAskFields, readAdminAgentAsk, type AdminAgentAsk } from "./admin-agent-ask.js"
export { adminCreditFields, readAdminCreditAsk, type AdminCreditAsk } from "./admin-credits-ask.js"
export { redoChangedNote, redoTooOldNote, undoStaysNote, type UndoStays } from "./undo-copy.js"
export { runUndoStays } from "./run-undo-stays.js"
export { productVersion } from "./product-version.js"
export { buildStamp } from "./build-stamp.js"
export { scrubbed, scrubbedText } from "./telemetry-scrub.js"
