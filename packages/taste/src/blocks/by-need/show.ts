import { inNeed } from "../define-block.js"
import { annotatedPicture } from "../show/annotated-picture/block.js"
import { apiExample } from "../show/api-example/block.js"
import { cardGrid } from "../show/card-grid/block.js"
import { caseCard } from "../show/case-card/block.js"
import { codeBlock } from "../show/code-block/block.js"
import { contact } from "../show/contact/block.js"
import { conversation } from "../show/conversation/block.js"
import { customerQuote } from "../show/customer-quote/block.js"
import { deviceShowcase } from "../show/device-showcase/block.js"
import { documentExcerpt } from "../show/document-excerpt/block.js"
import { figurePanels } from "../show/figure-panels/block.js"
import { heroPicture } from "../show/hero-picture/block.js"
import { iconGrid } from "../show/icon-grid/block.js"
import { locationMap } from "../show/location-map/block.js"
import { logoWall } from "../show/logo-wall/block.js"
import { medicalImagePanel } from "../show/medical-image-panel/block.js"
import { persona } from "../show/persona/block.js"
import { pictureAndText } from "../show/picture-and-text/block.js"
import { pictureGrid } from "../show/picture-grid/block.js"
import { pictureWithCaption } from "../show/picture-with-caption/block.js"
import { pressMentions } from "../show/press-mentions/block.js"
import { profile } from "../show/profile/block.js"
import { quoteWall } from "../show/quote-wall/block.js"
import { screenshot } from "../show/screenshot/block.js"
import { storyboard } from "../show/storyboard/block.js"
import { teamGrid } from "../show/team-grid/block.js"
import { terminalOutput } from "../show/terminal-output/block.js"
import { video } from "../show/video/block.js"

export const show = inNeed("show", [
  annotatedPicture,
  apiExample,
  cardGrid,
  caseCard,
  codeBlock,
  contact,
  conversation,
  customerQuote,
  deviceShowcase,
  documentExcerpt,
  figurePanels,
  heroPicture,
  iconGrid,
  locationMap,
  logoWall,
  medicalImagePanel,
  persona,
  pictureAndText,
  pictureGrid,
  pictureWithCaption,
  pressMentions,
  profile,
  quoteWall,
  screenshot,
  storyboard,
  teamGrid,
  terminalOutput,
  video,
])
