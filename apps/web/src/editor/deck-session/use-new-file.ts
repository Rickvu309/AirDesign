import { useState } from "react"
import { peekFirstRequest } from "@/lib/first-request"
import { autoSized, newFileStart } from "@/lib/new-file"
import { leaveSizeOnAuto } from "@/aira/auto-size"
import { replaceDeckAddress } from "@/lib/slide-address"
import type { OpenOptions } from "./use-deck"

type Asked = {
  readonly request?: string | undefined
  readonly asked: Pick<OpenOptions, "source" | "start" | "arrived">
}

function read(search: string): Asked {
  const request = peekFirstRequest()
  const start = newFileStart(search)
  return {
    request,
    asked: {
      ...(request === undefined ? {} : { source: "aira" }),
      ...(start.product === "deck" && autoSized(start) ? {} : { start }),
      arrived: (deck) => {
        if (autoSized(start)) leaveSizeOnAuto(deck)
        replaceDeckAddress(window.history, window.location, deck)
      },
    },
  }
}

export function useNewFile(id: string | null): Asked {
  const [asked] = useState(() => (id === null ? read(window.location.search) : { asked: {} }))
  return asked
}
