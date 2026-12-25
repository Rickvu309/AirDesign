import type * as doom from "@airdesign/doom"
import { type ComponentType, useEffect, useState } from "react"
import type { PhotoClient, PhotoHost } from "./photo-host"
import { photoOn } from "./photo-on"

type Tools = {
  readonly PhotoTools: ComponentType<PhotoHost>
  readonly PhotoEdits: ComponentType<{ readonly client: PhotoClient; readonly node: doom.NodeId }>
}

let loaded: Tools | undefined

function useTools(wanted: boolean): Tools | undefined {
  const [tools, setTools] = useState(loaded)
  useEffect(() => {
    if (!wanted || tools !== undefined) return
    let current = true
    void import("./photo-tools").then(
      (made) => {
        loaded = made
        if (current) setTools(made)
      },
      () => undefined,
    )
    return () => {
      current = false
    }
  }, [wanted, tools])
  return tools
}

export function PhotoBar(props: PhotoHost) {
  const viewing = props.client.role() === "can-view"
  const tools = useTools(!viewing && photoOn(props.view, props.selected) !== undefined)
  return tools === undefined || viewing ? null : <tools.PhotoTools {...props} />
}

export function PhotoEditList({
  client,
  view,
  ids,
}: {
  readonly client: PhotoClient
  readonly view: doom.Doom
  readonly ids: readonly doom.NodeId[]
}) {
  const photo = client.role() === "can-view" ? undefined : photoOn(view, ids)
  const tools = useTools(photo !== undefined)
  return tools === undefined || photo === undefined ? null : <tools.PhotoEdits client={client} node={photo.node} />
}
