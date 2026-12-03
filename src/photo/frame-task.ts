/** One pending still-image draw; the callback reads the latest control values. */
export function frameTask(draw: () => void,
  request: (callback: FrameRequestCallback) => number = callback => requestAnimationFrame(callback),
  cancel: (id: number) => void = id => cancelAnimationFrame(id),
) {
  let pending: number | undefined;
  return {
    request() {
      if (pending !== undefined) return;
      pending = request(() => { pending = undefined; draw(); });
    },
    cancel() {
      if (pending !== undefined) cancel(pending);
      pending = undefined;
    },
  };
}
