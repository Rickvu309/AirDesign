import { fontRoutes } from "@airdesign/fonts"
import {
  accountPaths,
  airaPaths,
  deckPaths,
  oauthPaths,
  signInPaths,
  signOutPaths,
  waitlistPaths,
} from "./deck-routes.js"
import { doomPaths } from "./doom-wire.js"
import { adminDataPaths } from "./admin-paths.js"
import { crashRoute } from "./crash.js"
import { feedbackRoute } from "./feedback.js"
import { imageUploadPath } from "./image-address.js"
import { intercomTokenRoute } from "./intercom.js"
import { logoRoutes } from "./logo-wire.js"
import { mcpPaths } from "./mcp-routes.js"
import { sharePaths } from "./share-wire.js"

export const browserApiPaths: readonly string[] = [
  ...Object.values(fontRoutes).map((route) => route.path),
  ...accountPaths,
  ...signInPaths,
  ...signOutPaths,
  ...waitlistPaths,
  ...deckPaths,
  ...doomPaths,
  ...oauthPaths,
  ...mcpPaths,
  ...airaPaths,
  ...sharePaths,
  feedbackRoute.path,
  crashRoute.path,
  intercomTokenRoute.path,
  logoRoutes.find.path,
  logoRoutes.site.path,
  imageUploadPath,
  ...Object.values(adminDataPaths),
]
