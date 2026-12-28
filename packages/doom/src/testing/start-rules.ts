import type { SlideContent } from "../intents/index.js"
import type { StartLayout } from "./title-placeholders.js"
import { gridPiece } from "./grid-piece.js"

export const starts: StartLayout = {
  deckName: { deck: "Blank deck", page: "Blank page", motion: "Blank video" },
  title: { name: "Title", chars: "Untitled" },
  subtitle: { name: "Subtitle", chars: "Subtitle" },
  slideName: { deck: "Slide", page: "Page", motion: "Shot" },
  middleShare: 1 / 2,
  titleHighShare: 11 / 125,
  subtitleHighShare: 1 / 8,
  titleTopShare: 2 / 27,
  titleOnlyHighShare: 1 / 9,
}

export const content: SlideContent = () => ({
  text: [
    {
      op: "insert",
      kind: "text",
      textStyle: "body",
      text: ["First point", "Second point", "Third point"].map((point) => `- ${point}`).join("\n"),
    },
  ],
  grid: [
    {
      op: "paste",
      box: { x: 120, y: 280 },
      piece: gridPiece("Grid", [
        ["", "Column one", "Column two", "Column three"],
        ...["Row one", "Row two", "Row three"].map((row) => [row, "Text", "Text", "Text"]),
      ]),
    },
  ],
})
