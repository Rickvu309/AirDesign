import type { Draw } from "@airdesign/doom"
import type { LayoutComparison } from "@airdesign/fonts"

import type { AdminOptions } from "./admin/admin-data.js"
import type { FeedbackSender } from "./account/linear-feedback.js"
import type { IntercomSecrets } from "./account/intercom-token.js"
import type { AiraSettings } from "./aira/aira.js"
import type { Closing } from "./aira/aira-closing.js"
import type { DeckScreenshots } from "./doom/deck-screenshots.js"
import type { FontSource } from "./platform/font-source.js"
import type { Leaving } from "./platform/leaving.js"
import type { DeckListen } from "./platform/listen.js"
import type { Sender } from "./platform/mail.js"
import type { InviteMails } from "./platform/mail-limit.js"
import type { OriginalStore } from "./platform/original-store.js"
import type { PinnedNet } from "./platform/pinned-net.js"
import type { AccountLimits, FilmMakers } from "./platform/account-limits.js"
import type { Sql } from "./platform/pool.js"
import type { InstrumentMcp, ReportCrash, Track } from "./signals/signals.js"
import type { ThreadWatch } from "./signals/thread-watch.js"
import type { Tally } from "./signals/truth-tally.js"
import type { PhotoService } from "./photo/photo-service.js"
import type { PictureSearch } from "./picture-search/picture-search.js"

export type ApiOptions = {
  readonly session: Sql
  readonly deck: Sql
  readonly listen: DeckListen
  readonly forwardFeedback?: FeedbackSender
  readonly send: Sender
  readonly showSignInLink?: boolean
  readonly publicOrigin: string
  readonly siteOrigin: string
  readonly cookieDomain?: string
  readonly now?: () => number
  readonly mint?: () => string
  readonly draw?: Draw
  readonly cpu?: () => number
  readonly hosts?: readonly string[]
  readonly resource: string
  readonly commit?: string
  readonly smokeToken?: string
  readonly originals?: OriginalStore
  readonly fonts?: FontSource
  readonly recordFontComparison?: (result: LayoutComparison) => void
  readonly imageNet?: PinnedNet
  readonly clientNet?: PinnedNet
  readonly logoNet?: PinnedNet
  readonly logoDevKey?: string
  readonly pictures?: PictureSearch
  readonly photoService?: PhotoService
  readonly films?: FilmMakers
  readonly accountLimits?: AccountLimits
  readonly screenshots?: DeckScreenshots
  readonly screenshotWait?: number
  readonly viewHold?: number
  readonly editorHold?: number
  readonly aira?: AiraSettings
  readonly closing?: Closing
  readonly leaving?: Leaving
  readonly forwardSecret?: string
  readonly inviteMails?: InviteMails
  readonly track?: Track
  readonly crash?: ReportCrash
  readonly instrumentMcp?: InstrumentMcp
  readonly watch?: ThreadWatch
  readonly truth?: Tally
  readonly intercom?: IntercomSecrets
  readonly trimHistory?: boolean
  readonly admin?: AdminOptions
}
