import { useState } from "react"
import { peekFirstRequest } from "@/lib/first-request"
import { newFileStart } from "@/lib/new-file"
import type { OpenOptions } from "./use-deck"

type Asked = { readonly request?: string | undefined; readonly asked: Pick<OpenOptions, "source" | "start"> }

function read(search: string): Asked {
  const request = peekFirstRequest()
  const start = newFileStart(search)
  return {
    request,
    asked: {
      ...(request === undefined ? {} : { source: "aira" }),
      ...(start.product === "deck" ? {} : { start }),
    },
  }
}

export function useNewFile(id: string | null): Asked {
  const [asked] = useState(() => (id === null ? read(window.location.search) : { asked: {} }))
  return asked
}
