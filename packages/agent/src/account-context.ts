import type { DeckId } from "@airdesign/catalog"

import type { Answer } from "./answer.js"
import type { DeckHost } from "./deck-host.js"
import type { AccountContext, Creation } from "./operation.js"

export function accountContext(
  host: DeckHost,
  once: string,
  deck: DeckId | undefined,
  refuse: (answer: Answer) => never,
  shared: () => void,
  show: (image: string) => void,
  creation: { current?: Creation } = {},
): AccountContext {
  return {
    host,
    once,
    deck,
    refuse,
    shared,
    show,
    get created() {
      return creation.current !== undefined
    },
    create: (made) => {
      creation.current = made
    },
  }
}
