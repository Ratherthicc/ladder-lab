/** Delays `run` until calls have stopped for `delayMs`, then runs it once with the last arguments. */
export function debounce<Args extends unknown[]>(
  run: (...args: Args) => void,
  delayMs: number,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Args | undefined;

  const flush = () => {
    clearTimeout(timer);
    const args = pending;
    pending = undefined;
    if (args) run(...args);
  };

  const call = (...args: Args) => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
  };

  return Object.assign(call, { flush });
}
