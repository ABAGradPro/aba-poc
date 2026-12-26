import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app-setup.js';
import { DatabaseService } from '../src/database/database.service.js';
import { FRIENDLY } from '../src/runs/runs.service.js';
import { FAKE_PLAN, FakeHermes } from './fake-hermes.js';
import { readEvents } from './plan-helper.js';

type P = { id: string; folder: string };

// FR17: Hermes proposes a plan before building; the user approves, revises or rejects it.
// Needs the local PostgreSQL from infra/compose.yml: pnpm --filter api test:e2e
describe('Plan approval before building (e2e)', () => {
  let app: INestApplication;
  let database: DatabaseService;
  let base: string;
  let owner: string;
  let other: string;
  const hermes = new FakeHermes();
  const ws = mkdtempSync(path.join(tmpdir(), 'aba-ws-'));

  const req = (method: string, url: string, cookie: string, body?: unknown) =>
    fetch(`${base}/api${url}`, {
      method,
      headers: { 'Content-Type': 'application/json', Cookie: cookie },
      body: body ? JSON.stringify(body) : undefined,
    });
  async function login(name: string) {
    const creds = { username: `e2e-${name}-${Date.now()}`, password: 'a long password' };
    const h = { 'Content-Type': 'application/json' };
    await fetch(`${base}/api/auth/register`, { method: 'POST', headers: h, body: JSON.stringify(creds) });
    const res = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: h, body: JSON.stringify(creds) });
    return res.headers.get('set-cookie')!.split(';')[0];
  }
  const create = async (): Promise<P> => (await req('POST', '/projects', owner, { name: 'Plan first' })).json();
  /** Starts a build and waits until its plan is ready; returns the run id. */
  async function planned(p: P, prompt = 'A bakery page'): Promise<string> {
    const { runId } = await (await req('POST', `/projects/${p.id}/runs`, owner, { prompt })).json();
    const events = await readEvents(base, owner, runId);
    expect(events.at(-1)).toMatchObject({ type: 'run.status', status: 'awaiting_approval' });
    return runId;
  }
  const versions = async (p: P) => (await (await req('GET', `/projects/${p.id}/versions`, owner)).json()) as unknown[];
  const hermesInputs = () => hermes.calls.filter((c) => c.path === '/v1/runs').map((c) => String(c.body.input));

  beforeAll(async () => {
    await hermes.start();
    hermes.workspaces = ws;
    process.env.HERMES_URL = hermes.url;
    process.env.HERMES_API_KEY = 'test-hermes-key';
    process.env.WORKSPACES_DIR = ws;
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.listen(0, '127.0.0.1');
    base = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
    database = app.get(DatabaseService);
    owner = await login('plan-owner');
    other = await login('plan-other');
  });

  afterEach(() => {
    hermes.script = 'complete';
    hermes.planReply = FAKE_PLAN;
  });

  afterAll(async () => {
    await database.user.deleteMany({ where: { username: { startsWith: 'e2e-' } } });
    await app.close();
    await hermes.stop();
    rmSync(ws, { recursive: true, force: true });
  });

  it('plans first and builds nothing until the plan is approved', async () => {
    const p = await create();
    const { runId } = await (await req('POST', `/projects/${p.id}/runs`, owner, { prompt: 'A bakery page' })).json();
    const events = await readEvents(base, owner, runId);
    expect(events.find((e) => e.type === 'plan.ready')).toMatchObject({ text: FAKE_PLAN });
    expect(events.at(-1)).toMatchObject({ status: 'awaiting_approval' });

    // Hermes was asked for a plan only, in its own conversation, and told not to touch files.
    const call = hermes.calls.find((c) => c.path === '/v1/runs' && c.body.input.includes('Request: A bakery page'))!;
    expect(call.body.input).toMatch(/^Plan only: do not build yet\./);
    expect(call.body.session_id).toMatch(new RegExp(`^${p.id}-plan-`));
    expect(call.body.instructions).toContain('Do not create, change or delete any files');

    // Nothing was built, the plan is saved, and the GUI can load it again after a reload.
    expect(existsSync(path.join(ws, p.folder, 'index.html'))).toBe(false);
    expect(await versions(p)).toHaveLength(0);
    expect(await database.run.findUnique({ where: { id: runId } })).toMatchObject({
      status: 'awaiting_approval',
      plan: FAKE_PLAN,
    });
    expect(await (await req('GET', `/projects/${p.id}/plan`, owner)).json()).toEqual({
      pending: { runId, prompt: 'A bakery page', plan: FAKE_PLAN },
    });
    // A browser that reconnects gets the plan again, ending with "awaiting_approval".
    const again = await readEvents(base, owner, runId);
    expect(again.slice(-2)).toMatchObject([
      { type: 'plan.ready', text: FAKE_PLAN },
      { type: 'run.status', status: 'awaiting_approval' },
    ]);
  });

  it('builds the app following the approved plan, on the same run', async () => {
    const p = await create();
    const runId = await planned(p);
    const res = await req('POST', `/runs/${runId}/approve`, owner);
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ runId });

    const events = await readEvents(base, owner, runId);
    expect(events.find((e) => e.type === 'version.created')).toBeTruthy();
    expect(events.at(-1)).toMatchObject({ status: 'completed' });
    expect(hermesInputs().at(-1)).toContain(`Request: A bakery page\nApproved plan (follow it):\n${FAKE_PLAN}`);
    expect(existsSync(path.join(ws, p.folder, 'index.html'))).toBe(true);
    expect(await versions(p)).toHaveLength(1);
    expect(await (await req('GET', `/projects/${p.id}/plan`, owner)).json()).toEqual({ pending: null });
    // Approving twice does not build twice.
    expect((await req('POST', `/runs/${runId}/approve`, owner)).status).toBe(409);
  });

  it('makes a new plan with the requested changes, which waits for approval again', async () => {
    const p = await create();
    const runId = await planned(p);
    hermes.planReply = '1. One page only, with a dark green theme.';
    const res = await req('POST', `/runs/${runId}/revise`, owner, { changes: 'Only one page, dark green' });
    expect(res.status).toBe(202);
    const events = await readEvents(base, owner, runId);
    expect(events.at(-1)).toMatchObject({ status: 'awaiting_approval' });
    expect(events.find((e) => e.type === 'plan.ready')).toMatchObject({ text: '1. One page only, with a dark green theme.' });

    const input = hermesInputs().at(-1)!;
    expect(input).toContain(`Your previous plan:\n${FAKE_PLAN}`);
    expect(input).toContain('The user asked for these changes: Only one page, dark green');
    expect(await versions(p)).toHaveLength(0);
    expect((await req('POST', `/runs/${runId}/revise`, owner, { changes: '' })).status).toBe(400);
  });

  it('builds nothing when the plan is rejected, and a new prompt replaces a waiting plan', async () => {
    const p = await create();
    const runId = await planned(p);
    expect(await (await req('POST', `/runs/${runId}/reject`, owner)).json()).toEqual({ status: 'rejected' });
    expect((await req('POST', `/runs/${runId}/approve`, owner)).status).toBe(409);
    expect(await versions(p)).toHaveLength(0);
    expect(await (await req('GET', `/projects/${p.id}/plan`, owner)).json()).toEqual({ pending: null });

    const first = await planned(p, 'first idea');
    const second = await planned(p, 'second idea');
    expect(await database.run.findUnique({ where: { id: first } })).toMatchObject({ status: 'rejected' });
    expect((await (await req('GET', `/projects/${p.id}/plan`, owner)).json()).pending.runId).toBe(second);
  });

  it('fails kindly when Hermes gives no plan, and only the owner can answer a plan', async () => {
    const p = await create();
    hermes.planReply = '';
    const { runId: empty } = await (await req('POST', `/projects/${p.id}/runs`, owner, { prompt: 'x' })).json();
    expect((await readEvents(base, owner, empty)).at(-1)).toMatchObject({ status: 'failed', text: FRIENDLY.noPlan });

    hermes.planReply = FAKE_PLAN;
    const runId = await planned(p);
    for (const action of ['approve', 'reject']) {
      expect((await req('POST', `/runs/${runId}/${action}`, other)).status).toBe(404);
    }
    expect((await req('POST', `/runs/${runId}/revise`, other, { changes: 'x' })).status).toBe(404);
    expect((await req('GET', `/projects/${p.id}/plan`, other)).status).toBe(404);
    expect((await fetch(`${base}/api/runs/${runId}/approve`, { method: 'POST' })).status).toBe(401);
    expect((await req('POST', '/runs/not-a-uuid/approve', owner)).status).toBe(404);
    // The plan is still waiting for its owner.
    expect((await database.run.findUnique({ where: { id: runId } }))!.status).toBe('awaiting_approval');
  });
});
