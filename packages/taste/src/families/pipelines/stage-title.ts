import type { Kit } from "../../parts/index.js"

export function refuseWideTitle(
  title: string | undefined,
  width: number,
  kit: Kit,
  refuse: (field: string, note: string) => never,
) {
  if ((title ?? "").split(/ +/u).some((word) => word !== "" && kit.labelSize(word, "heading").w > width))
    refuse("title", "shorten the longest word in the title to fit the slide")
}
