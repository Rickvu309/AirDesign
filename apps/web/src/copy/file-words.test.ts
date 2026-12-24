import { expect, it } from "vitest"
import { accountCopy } from "./account-copy"
import * as connectAgent from "./connect-agent-copy"
import * as connect from "./connect-copy"
import { fileWords, homeCopy } from "./home-copy"
import { disconnectBodyOf, emptyTrashTitleOf, productCopy } from "./product-copy"
import { settingsCopy } from "./settings-copy"

const meansOnlyDecks: readonly string[] = [productCopy.newDeck, settingsCopy.slideSizeBody]

const wordsIn = (value: unknown): readonly string[] => {
  if (typeof value === "string") return [value]
  return typeof value === "object" && value !== null ? Object.values(value).flatMap(wordsIn) : []
}

it("calls everything a person has files where no one file is open", () => {
  const said = wordsIn([
    accountCopy,
    connectAgent,
    connect,
    homeCopy,
    fileWords.foundOf(2),
    fileWords.noMatchTitleOf("board"),
    productCopy,
    disconnectBodyOf("Claude"),
    emptyTrashTitleOf(2),
    settingsCopy,
  ]).filter((words) => !meansOnlyDecks.includes(words))
  expect(said.length).toBeGreaterThan(100)
  expect(said.filter((words) => /\b(?:deck|page)s\b|\bnew deck\b/iu.test(words))).toEqual([])
})
