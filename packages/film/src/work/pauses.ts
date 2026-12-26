import { turns } from "../later.js"

const patience = 1000

export function pauses(gl: WebGL2RenderingContext, time: Pick<Performance, "now"> = performance) {
  const turn = turns()
  const spot = new Uint8Array(4)
  function finish() {
    const held = gl.getParameter(gl.READ_FRAMEBUFFER_BINDING) as WebGLFramebuffer | null
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, spot)
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, held)
  }
  let deaf = false
  const until = async (over: () => boolean) => {
    if (deaf) {
      finish()
      await turn()
      return
    }
    const begun = time.now()
    do {
      await turn()
      if (over()) return
    } while (time.now() - begun < patience)
    finish()
    await turn()
    deaf = !over()
  }
  return {
    turn,
    until,
    async untilDrawn() {
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      if (fence === null) return
      await until(() => gl.clientWaitSync(fence, 0, 0) !== gl.TIMEOUT_EXPIRED)
      gl.deleteSync(fence)
    },
  }
}
