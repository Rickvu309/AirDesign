import type { ServerResponse } from "node:http"

type Reader = (raw: unknown) => { readonly ok: boolean }

export type Accepted<Read extends Reader> = Extract<ReturnType<Read>, { readonly ok: true }>

export type SignedJson = { readonly email: string; readonly raw: unknown }

export type PostRoute<Visit> = {
  readonly method: "POST"
  readonly caller: "own-page"
  readonly path: string
  readonly serve: (visit: Visit) => Promise<void>
}

export type JsonHttp<Visit> = {
  readonly signedJson: (visit: Visit) => Promise<SignedJson | undefined>
  readonly answerSize: (res: ServerResponse) => void
  readonly sendJson: (res: ServerResponse, status: number, body: unknown, cookie?: string | readonly string[]) => void
  readonly jsonRoute: <Read extends Reader>(
    served: { readonly path: string; readonly read: Read },
    answer: (visit: Visit, parsed: Accepted<Read>, email: string) => Promise<unknown>,
  ) => PostRoute<Visit>
}
