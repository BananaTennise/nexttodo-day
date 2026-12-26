/** The user's daily routine and how those hours show on the timeline. */
export interface Routine {
  wake: string;
  sleep: string;
  fold: boolean;
}

const KEY = "routine";
const DEFAULT_WAKE = "07:00";
const DEFAULT_SLEEP = "23:00";
const TIME = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

function isTime(value: unknown): value is string {
  return typeof value === "string" && TIME.test(value);
}

/** Settings are shared, so they live in `nt.storage`; missing or bad values fall back to defaults. */
export async function loadRoutine(): Promise<Routine> {
  const stored = (await nt.storage.get(KEY)) as unknown as Partial<Routine> | undefined;
  const wake = isTime(stored?.wake) ? stored.wake : DEFAULT_WAKE;
  const sleep = isTime(stored?.sleep) ? stored.sleep : DEFAULT_SLEEP;
  if (wake === sleep) return { wake: DEFAULT_WAKE, sleep: DEFAULT_SLEEP, fold: stored?.fold === true };
  return { wake, sleep, fold: stored?.fold === true };
}

export async function saveRoutine(routine: Routine): Promise<void> {
  await nt.storage.set(KEY, { ...routine });
}
