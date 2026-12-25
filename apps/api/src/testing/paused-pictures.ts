import { type PictureRequest, ServerPictures } from "../picture/server-pictures.js"

export class PausedPictures extends ServerPictures {
  paused = false

  override paint(request: PictureRequest): ReturnType<ServerPictures["paint"]> {
    if (!this.paused) return super.paint(request)
    return Promise.resolve({ failure: "refused", note: `No screenshot of ${request.slide}: the server is paused.` })
  }
}
