/**
 * A backup request for the slow ones (2026-11-16). Starts `run`; if it hasn't answered after
 * `afterMs`, starts it a second time and keeps whichever answers first, cancelling the other.
 * OpenAI is now and then much slower than usual (a few replies took 6–9 s); most answer well before
 * `afterMs`, so only those few cost a second call. Same request, same model: nothing changes in
 * what is written.
 *
 * - The first fails before the backup starts: that error, at once (no backup).
 * - Once both run: the first success wins; it fails only when both have failed (the last error).
 * `attempt` is 0 for the first call and 1 for the backup (to give it a shorter time limit).
 */
export function hedged<T>(run: (signal: AbortSignal, attempt: number) => Promise<T>, afterMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const controllers: AbortController[] = [];
    let settled = false;
    let running = 0;
    let backupStarted = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const finish = (end: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      for (const controller of controllers) controller.abort();
      end();
    };

    const start = (attempt: number) => {
      const controller = new AbortController();
      controllers.push(controller);
      running += 1;
      run(controller.signal, attempt).then(
        (value) => finish(() => resolve(value)),
        (error) => {
          running -= 1;
          // Before the backup: fail at once. After: only when nothing is left running.
          if (!backupStarted || running === 0) finish(() => reject(error));
        },
      );
    };

    start(0);
    timer = setTimeout(() => {
      if (settled) return;
      backupStarted = true;
      start(1);
    }, afterMs);
  });
}
