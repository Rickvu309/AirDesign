const patience = 1000

export function pauses(gl: WebGL2RenderingContext, time: Pick<Performance, "now"> = performance) {
  const channel = new MessageChannel()
  const waiting: (() => void)[] = []
  channel.port1.onmessage = () => waiting.shift()?.()
  const turn = async () =>
    new Promise<void>((resolve) => {
      waiting.push(resolve)
      channel.port2.postMessage(0)
    })
  let deaf = false
  const until = async (over: () => boolean) => {
    if (deaf) {
      gl.finish()
      await turn()
      return
    }
    const begun = time.now()
    do {
      await turn()
      if (over()) return
    } while (time.now() - begun < patience)
    deaf = true
    gl.finish()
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
