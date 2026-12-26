import 'dotenv/config';
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app-setup.js';
import { DatabaseService } from '../src/database/database.service.js';
import { FakeHermes } from './fake-hermes.js';
import { approvePlan } from './plan-helper.js';

type P = { id: string; folder: string };

// FR5: view and download the generated code.
// Needs the local PostgreSQL from infra/compose.yml: pnpm --filter api test:e2e
describe('View and download the code (e2e)', () => {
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
  const create = async (): Promise<P> => (await req('POST', '/projects', owner, { name: 'Code view' })).json();
  async function built(): Promise<P> {
    hermes.script = 'complete';
    const p = await create();
    const { runId } = await (await req('POST', `/projects/${p.id}/runs`, owner, { prompt: 'A bakery page' })).json();
    await approvePlan(base, owner, runId);
    await (await fetch(`${base}/api/runs/${runId}/events`, { headers: { Cookie: owner } })).text();
    return p;
  }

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
    owner = await login('code-owner');
    other = await login('code-other');
  });

  afterAll(async () => {
    await database.user.deleteMany({ where: { username: { startsWith: 'e2e-' } } });
    await app.close();
    await hermes.stop();
    rmSync(ws, { recursive: true, force: true });
  });

  it('shows the site files in a fixed order', async () => {
    const p = await built();
    const res = await req('GET', `/projects/${p.id}/code/files`, owner);
    expect(res.status).toBe(200);
    const files: { name: string; content: string }[] = await res.json();
    expect(files.map((f) => f.name)).toEqual(['index.html', 'styles.css', 'app.js', 'aba-overrides.css']);
    expect(files[0].content).toContain('data-aba-id');
    expect(files[1].content).toBe('body{font-family:sans-serif}');
  });

  it('downloads the current version as a zip, without .git or .aba', async () => {
    const p = await built();
    // An ABA-only file, committed with the next change: it must not be in the download.
    mkdirSync(path.join(ws, p.folder, '.aba'), { recursive: true });
    writeFileSync(path.join(ws, p.folder, '.aba', 'stock.json'), '{}\n');
    await req('POST', `/projects/${p.id}/edits/offset`, owner, { id: 'title', dx: 5, dy: 0 });

    const res = await req('GET', `/projects/${p.id}/code/download`, owner);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('application/zip');
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename="${p.folder}.zip"`);
    const zip = Buffer.from(await res.arrayBuffer());
    expect(zip.subarray(0, 2).toString('latin1')).toBe('PK'); // a zip file
    const names = zip.toString('latin1'); // file names are stored as plain text in a zip
    for (const f of ['index.html', 'styles.css', 'app.js', 'aba-overrides.css']) {
      expect(names).toContain(`${p.folder}/${f}`);
    }
    expect(names).not.toContain('.aba/');
    expect(names).not.toContain('.git/');
  });

  it('refuses a download before the first build', async () => {
    const p = await create();
    const res = await req('GET', `/projects/${p.id}/code/download`, owner);
    expect(res.status).toBe(400);
    expect((await res.json()).message).toBe('Build the app first, then download it.');
    expect(await (await req('GET', `/projects/${p.id}/code/files`, owner)).json()).toEqual([]);
  });

  it("hides another user's code (404) and needs a login (401)", async () => {
    const p = await built();
    expect((await req('GET', `/projects/${p.id}/code/files`, other)).status).toBe(404);
    expect((await req('GET', `/projects/${p.id}/code/download`, other)).status).toBe(404);
    expect((await req('GET', `/projects/${p.id}/code/download`, '')).status).toBe(401);
  });
});
