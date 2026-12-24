/**
 * Runs a job one at a time. A call while a run is under way starts no second one beside it, but the job runs once more
 * after it: that run read its data before the call, so it may have missed what the caller has just changed. Any number
 * of calls meanwhile share that one more run. Every caller gets the sum of the runs it waited for.
 */
export function oneAtATime<Args extends unknown[]>(job: (...args: Args) => Promise<number>) {
  let running: Promise<number> | undefined;
  let next: Args | undefined;

  async function runAll(first: Args): Promise<number> {
    let done = 0;
    try {
      for (let args: Args | undefined = first; args; ) {
        next = undefined;
        done += await job(...args);
        args = next;
      }
      return done;
    } finally {
      running = undefined;
    }
  }

  return (...args: Args): Promise<number> => {
    if (running) next = args;
    else running = runAll(args);
    return running;
  };
}
