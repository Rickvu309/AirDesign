export function pauses(gl: WebGL2RenderingContext) {
  const channel = new MessageChannel()
  const waiting: (() => void)[] = []
  channel.port1.onmessage = () => waiting.shift()?.()
  const turn = async () =>
    new Promise<void>((resolve) => {
      waiting.push(resolve)
      channel.port2.postMessage(0)
    })
  return {
    turn,
    async untilDrawn() {
      const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
      gl.flush()
      if (fence === null) return
      do await turn()
      while (gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED)
      gl.deleteSync(fence)
    },
  }
}
