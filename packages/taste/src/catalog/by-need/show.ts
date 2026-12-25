import { dataBlock, inNeed } from "../../families/kit/index.js"
import { annotatedPicture } from "../../blocks/show/annotated-picture/block.js"
import { apiExample } from "../../blocks/show/api-example/block.js"
import { backdrop } from "../../blocks/show/backdrop/block.js"
import { balloon } from "../../blocks/show/balloon/block.js"
import { cardGrid } from "../../blocks/show/card-grid/block.js"
import { caseCard } from "../../blocks/show/case-card/block.js"
import { character } from "../../blocks/show/character/block.js"
import { codeBlock } from "../../blocks/show/code-block/block.js"
import { contact } from "../../blocks/show/contact/block.js"
import { conversation } from "../../blocks/show/conversation/block.js"
import { cubes } from "../../blocks/show/cubes/block.js"
import { customerQuote } from "../../blocks/show/customer-quote/block.js"
import { deviceShowcase } from "../../blocks/show/device-showcase/block.js"
import { documentExcerpt } from "../../blocks/show/document-excerpt/block.js"
import { figurePanels } from "../../blocks/show/figure-panels/block.js"
import heroPicture from "../../blocks/show/hero-picture/block.json" with { type: "json" }
import { iconGrid } from "../../blocks/show/icon-grid/block.js"
import { locationMap } from "../../blocks/show/location-map/block.js"
import { logoWall } from "../../blocks/show/logo-wall/block.js"
import { medicalImagePanel } from "../../blocks/show/medical-image-panel/block.js"
import { peep } from "../../blocks/show/peep/block.js"
import { persona } from "../../blocks/show/persona/block.js"
import { pictureAndText } from "../../blocks/show/picture-and-text/block.js"
import { pictureGrid } from "../../blocks/show/picture-grid/block.js"
import pictureWithCaption from "../../blocks/show/picture-with-caption/block.json" with { type: "json" }
import { pressMentions } from "../../blocks/show/press-mentions/block.js"
import { profile } from "../../blocks/show/profile/block.js"
import { quoteWall } from "../../blocks/show/quote-wall/block.js"
import { screenshot } from "../../blocks/show/screenshot/block.js"
import { soundEffect } from "../../blocks/show/sound-effect/block.js"
import { statusWindow } from "../../blocks/show/status-window/block.js"
import { storyboard } from "../../blocks/show/storyboard/block.js"
import { teamGrid } from "../../blocks/show/team-grid/block.js"
import { terminalOutput } from "../../blocks/show/terminal-output/block.js"
import { video } from "../../blocks/show/video/block.js"

export const show = inNeed("show", [
  annotatedPicture,
  apiExample,
  backdrop,
  balloon,
  cardGrid,
  caseCard,
  character,
  codeBlock,
  contact,
  conversation,
  cubes,
  customerQuote,
  deviceShowcase,
  documentExcerpt,
  figurePanels,
  dataBlock(heroPicture),
  iconGrid,
  locationMap,
  logoWall,
  medicalImagePanel,
  peep,
  persona,
  pictureAndText,
  pictureGrid,
  dataBlock(pictureWithCaption),
  pressMentions,
  profile,
  quoteWall,
  screenshot,
  soundEffect,
  statusWindow,
  storyboard,
  teamGrid,
  terminalOutput,
  video,
])
