// =============================================================================
// plan-helper.ts - shared test step for FR17: a build first waits for the user
// to approve Hermes' plan. Tests that only need a built app call approvePlan()
// right after starting the run; the run keeps its id, so they then follow the
// same run's events until the build is finished, as before.
// =============================================================================

/** Reads a run's events (Server-Sent Events) until the stream ends. */
export async function readEvents(base: string, cookie: string, runId: string): Promise<any[]> {
  const res = await fetch(`${base}/api/runs/${runId}/events`, { headers: { Cookie: cookie } });
  if (res.status !== 200) throw new Error(`events answered ${res.status}`);
  const text = await res.text();
  return text
    .split('\n')
    .filter((l) => l.startsWith('data:'))
    .map((l) => JSON.parse(l.slice(5)));
}

/** Waits until the plan is ready, then approves it (the build starts on the same run). */
export async function approvePlan(base: string, cookie: string, runId: string): Promise<void> {
  const events = await readEvents(base, cookie, runId);
  const last = events.at(-1);
  if (last?.status !== 'awaiting_approval') throw new Error(`no plan to approve: ${JSON.stringify(last)}`);
  const res = await fetch(`${base}/api/runs/${runId}/approve`, { method: 'POST', headers: { Cookie: cookie } });
  if (res.status !== 202) throw new Error(`approve answered ${res.status}`);
}
