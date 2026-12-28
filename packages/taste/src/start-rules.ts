import type { StartLayout } from "./templates/slide-placeholders.js"

export const startRules: StartLayout = {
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
