// =============================================================================
// hermes.client.ts - the only code that talks to the Hermes agent.
// Hermes runs in Docker on http://127.0.0.1:8642. ABA sends it a task (a
// "run"), listens to its live events while it works, answers its approval
// questions, and can stop it. Every request carries HERMES_API_KEY.
// =============================================================================
import { Injectable } from '@nestjs/common';
import { StreamParser } from './stream-parser.js';

/** One event from Hermes' run stream, e.g. { event: "tool.started", run_id, ... }. */
export type HermesEvent = { event: string; [key: string]: unknown };

/** Hermes could not be reached or refused the request. */
export class HermesUnavailableError extends Error {}

/** Talks to the Hermes Runs API (POST /v1/runs, its event stream, approval and stop). */
@Injectable()
export class HermesClient {
  // ----- Connection helpers -----

  /** Hermes' address, from HERMES_URL in .env. */
  private get base(): string {
    return process.env.HERMES_URL ?? 'http://127.0.0.1:8642';
  }

  /** The key Hermes expects on every request. */
  private headers(): Record<string, string> {
    const key = process.env.HERMES_API_KEY;
    if (!key) throw new HermesUnavailableError('HERMES_API_KEY is not set');
    return { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  }

  /** Sends a JSON POST to Hermes; gives up after `timeoutMs`. */
  private async post(path: string, body: unknown, timeoutMs = 5000): Promise<Response> {
    try {
      return await fetch(`${this.base}${path}`, {
        method: 'POST',
        headers: this.headers(),
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err) {
      throw new HermesUnavailableError(`Hermes is not reachable: ${String(err)}`);
    }
  }

  // ----- Start a run -----

  /** Starts a run and returns Hermes' run id. */
  async startRun(input: string, instructions: string, sessionId: string): Promise<string> {
    const res = await this.post('/v1/runs', {
      input,
      instructions,
      session_id: sessionId,
    });
    if (!res.ok) {
      throw new HermesUnavailableError(`Hermes refused the run (HTTP ${res.status})`);
    }
    const body = (await res.json()) as { run_id?: string };
    if (!body.run_id) throw new HermesUnavailableError('Hermes returned no run id');
    return body.run_id;
  }

  // ----- Follow a run -----

  /** Yields the run's events until Hermes closes the stream or `signal` aborts. */
  async *events(runId: string, signal: AbortSignal): AsyncGenerator<HermesEvent> {
    let res: Response;
    try {
      res = await fetch(`${this.base}/v1/runs/${encodeURIComponent(runId)}/events`, {
        headers: { ...this.headers(), Accept: 'text/event-stream' },
        signal,
      });
    } catch (err) {
      throw new HermesUnavailableError(`Hermes event stream failed: ${String(err)}`);
    }
    if (!res.ok || !res.body) {
      throw new HermesUnavailableError(`Hermes event stream failed (HTTP ${res.status})`);
    }
    // Read the stream piece by piece and hand back each complete event.
    const parser = new StreamParser();
    const decoder = new TextDecoder();
    for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
      for (const payload of parser.push(decoder.decode(chunk, { stream: true }))) {
        if (payload && typeof (payload as HermesEvent).event === 'string') {
          yield payload as HermesEvent;
        }
      }
    }
  }

  // ----- Control a run -----

  /** Answers Hermes when it asks permission for a risky command: allow once, or deny. */
  async approve(runId: string, choice: 'deny' | 'once', requestId?: string): Promise<void> {
    await this.post(`/v1/runs/${encodeURIComponent(runId)}/approval`, {
      choice,
      ...(requestId ? { request_id: requestId } : {}),
    });
  }

  /** Asks Hermes to stop a run (used by the Stop button and time limits). */
  async stop(runId: string): Promise<void> {
    await this.post(`/v1/runs/${encodeURIComponent(runId)}/stop`, {});
  }
}
