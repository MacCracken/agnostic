// The Crews view's logic (src/webgui/plugins/crews/index.html), run in Node against a fake agnostic.
//
// The fake answers what the view reaches through the bridge the way the server does: the listing
// by cursor with `?status=` (0.1.10), a crew's outcome, its plan, its events by `?after=` cursor,
// and cancel — including a cancelled crew whose finished tasks' results arrive after the cancel.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPage, tick } from './harness.mjs';

const page = loadPage('src/webgui/plugins/crews/index.html');
const C = page.get(`({ FILTERS, PAGE_SIZE, mergeFirstPage, paramsFor, listsBefore, validRow, taskTitle, fmtMicro,
  fmtTokens, fmtDuration, CrewList, CrewDetail, CrewsApp, CrewComposer, blankCrew, teamCrewBody, recommendationOf,
  membersFromPreset, TEAM_MAX, toolCallsOf, fmtJson })`);

const uuid = (n) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const ACTIVE = ['pending', 'running'];

class FakeAgnostic {
  constructor() {
    this.crews = [];          // listing rows, any order
    this.docs = new Map();    // id → GET /crews/{id}
    this.plans = new Map();   // id → plan
    this.events = new Map();  // id → [{seq, at_ms, type, data}]
    this.status = new Map();  // id → live status for /events
    this.held = new Set();    // ids the ledger holds (events and plan answer)
    this.oldest = new Map();  // id → the oldest seq the window still holds (absent: 1)
    this.calls = [];
    this.cancelAnswer = 200;
    this.submitAnswer = null;  // {status, data} in place of accepting a crew
    this.seen = new Map();     // Idempotency-Key → the crew it started
    this.presets = new Map([['quality-lean', { name: 'quality-lean', agents: [{ agent_key: 'qa-manager', role: 'QA Manager' }, { agent_key: 'qa', role: 'QA Engineer' }] }]]);
    this.recommendation = { preset: 'quality-lean', domain: 'quality', size: 'lean', reason: 'the description reads as quality work: 1 word matched', matched: ['test'],
      alternatives: [{ preset: 'quality-standard', reason: 'the middle size of the same team' }] };
  }
  answer(status, data) { return Promise.resolve({ status, data: data === undefined ? null : structuredClone(data), etag: null }); }
  addCrew(n, status, extra = {}) {
    const id = uuid(n);
    const row = Object.assign({ crew_id: id, name: 'crew ' + n, status, submitted_at: 1000 + n }, extra);
    this.crews.push(row);
    this.docs.set(id, { crew_id: id, status, name: row.name, submitted_at: row.submitted_at, results: [], usage: {} });
    this.status.set(id, status);
    this.events.set(id, []);
    this.held.add(id);
    return id;
  }
  emit(id, type, data) {
    const evs = this.events.get(id);
    evs.push({ seq: evs.length + 1, at_ms: evs.length * 10, type, data });
  }
  request(method, path, body, opts) {
    this.calls.push({ method, path, body, opts });
    const [bare, query] = path.split('?');
    const q = new URLSearchParams(query || '');
    let m;
    if (method === 'POST' && bare === '/api/v1/preset-recommendations') return this.answer(200, this.recommendation);
    if (method === 'GET' && (m = bare.match(/^\/api\/v1\/presets\/([a-z0-9-]+)$/))) {
      return this.presets.has(m[1]) ? this.answer(200, this.presets.get(m[1])) : this.answer(404, { error: 'preset not found' });
    }
    if (method === 'POST' && bare === '/api/v1/crews') {
      if (this.submitAnswer) return this.answer(this.submitAnswer.status, this.submitAnswer.data);
      const key = opts && opts.idempotencyKey;
      if (key && this.seen.has(key)) return this.answer(202, { crew_id: this.seen.get(key), status: 'pending', replayed: true });
      const n = 500 + this.crews.length;
      const id = this.addCrew(n, 'pending', { name: body.name });
      if (key) this.seen.set(key, id);
      this.plans.set(id, { crew_id: id, process: 'sequential', tasks: [], agents: body.team.members.map((m, i) => ({ key: 'agent-' + i, name: m.role, role: m.role })) });
      return this.answer(202, { crew_id: id, status: 'pending', name: body.name });
    }
    if (method === 'GET' && bare === '/api/v1/crews') {
      const limit = Number(q.get('limit') || 50);
      const st = q.get('status');
      let rows = this.crews.slice().sort((a, b) => (C.listsBefore(a, b) ? -1 : 1));
      if (st) rows = rows.filter((c) => (st === 'active' ? ACTIVE.includes(c.status) : c.status === st));
      const before = q.get('before');
      if (before) {
        const [ms, id] = [Number(before.split('.')[0]), before.slice(before.indexOf('.') + 1)];
        rows = rows.filter((c) => c.submitted_at < ms || (c.submitted_at === ms && c.crew_id < id));
      }
      const pageRows = rows.slice(0, limit);
      const out = { crews: pageRows, scope: 'acme' };
      if (rows.length > limit) { const l = pageRows[pageRows.length - 1]; out.next = l.submitted_at + '.' + l.crew_id; }
      return this.answer(200, out);
    }
    if ((m = bare.match(/^\/api\/v1\/crews\/([0-9a-f-]{36})$/)) && method === 'GET') {
      const d = this.docs.get(m[1]);
      return d ? this.answer(200, d) : this.answer(404, { error: 'crew not found' });
    }
    if ((m = bare.match(/^\/api\/v1\/crews\/([0-9a-f-]{36})\/plan$/)) && method === 'GET') {
      const p = this.plans.get(m[1]);
      return p && this.held.has(m[1]) ? this.answer(200, p) : this.answer(404, { error: 'not held' });
    }
    if ((m = bare.match(/^\/api\/v1\/crews\/([0-9a-f-]{36})\/events$/)) && method === 'GET') {
      if (!this.held.has(m[1])) return this.answer(404, { error: 'crew not found' });
      // As the server's ring answers: what is still held after the cursor, and how many
      // numbers after it had already left the window (`missed`).
      const after = Number(q.get('after') || 0);
      const oldest = this.oldest.get(m[1]) || 1;
      const evs = this.events.get(m[1]).filter((e) => e.seq > Math.max(after, oldest - 1));
      return this.answer(200, { crew_id: m[1], status: this.status.get(m[1]), events: evs,
        next: Math.max(after, this.events.get(m[1]).length), missed: Math.max(0, oldest - (after + 1)),
        lost_events: 0, dropped_events: oldest - 1 });
    }
    if ((m = bare.match(/^\/api\/v1\/crews\/([0-9a-f-]{36})\/cancel$/)) && method === 'POST') {
      if (this.cancelAnswer !== 200) return this.answer(this.cancelAnswer, { error: 'no' });
      this.status.set(m[1], 'cancelled');
      this.docs.get(m[1]).status = 'cancelled';
      return this.answer(200, { crew_id: m[1], status: 'cancelled' });
    }
    return this.answer(404, { error: 'no route ' + method + ' ' + bare });
  }
}

/** A host for the view, wired to `fake` — the kit's interface. */
function hostFor(fake, { params = '', perms = ['crews:read', 'crews:write'], role = 'operator', views = ['crews', 'swarm'], navigate = true } = {}) {
  const changes = new Set(), paramFns = new Set();
  const host = {
    mode: 'connected', params, navigated: [],
    request: (m, p, b, o) => fake.request(m, p, b, o),
    can: (x) => perms.includes(x), has: (f) => (f === 'navigate' ? navigate : true),
    pluginId: () => 'crews', role: () => role, mayWrite: () => role !== 'viewer',
    hasView: (id) => views.includes(id),
    param(name) {
      for (const pair of host.params.split('&')) {
        const i = pair.indexOf('=');
        if ((i < 0 ? pair : pair.slice(0, i)) === name) return decodeURIComponent(i < 0 ? '' : pair.slice(i + 1));
      }
      return '';
    },
    navigate(to, p) {
      if (!navigate) return false;
      host.navigated.push([to, p || '']);
      // The shell answers a navigate to this same view with its new params.
      if (to === 'crews') setTimeout(() => { host.params = p || ''; for (const fn of paramFns) fn(host.params); }, 0);
      return true;
    },
    onChange: (fn) => { changes.add(fn); return () => changes.delete(fn); },
    onParams: (fn) => { paramFns.add(fn); return () => paramFns.delete(fn); },
    connect() { for (const fn of changes) fn(host); },
  };
  return host;
}

test('mergeFirstPage keeps later pages and replaces what the fresh page covers', () => {
  const row = (n, st = 'completed') => ({ crew_id: uuid(n), status: st, submitted_at: 1000 + n });
  // held: 9..5 (two pages of the old listing), next after 5
  const held = [row(9, 'running'), row(8), row(7), row(6), row(5)];
  // fresh first page of 3: a new crew 10, and 9 finished
  const fresh = [row(10, 'running'), row(9), row(8)];
  const m = C.mergeFirstPage(held, 'cursor-after-5', fresh, 'cursor-after-8');
  assert.deepEqual(m.crews.map((c) => c.crew_id), [10, 9, 8, 7, 6, 5].map(uuid), 'new first, the rest kept after');
  assert.equal(m.crews[1].status, 'completed', 'and a crew the fresh page covers takes its fresh state');
  assert.equal(m.next, 'cursor-after-5', 'the cursor continues past what was kept');
  const all = C.mergeFirstPage(held, 'x', fresh, null);
  assert.equal(all.crews.length, 3, 'a fresh page with no next IS the whole listing');
  assert.equal(all.next, null);
  const none = C.mergeFirstPage(held, 'x', [row(9)], 'c9');
  assert.deepEqual(none.crews.map((c) => c.crew_id), [9, 8, 7, 6, 5].map(uuid));
  const gone = C.mergeFirstPage([row(9, 'running'), row(8)], null, [row(8)], null);
  assert.deepEqual(gone.crews.map((c) => c.crew_id), [uuid(8)], 'a crew that left the filter goes');
});

test('params name the filter and the crew, leaving out the defaults', () => {
  assert.equal(C.paramsFor('all', ''), '');
  assert.equal(C.paramsFor('active', ''), 'status=active');
  assert.equal(C.paramsFor('all', uuid(1)), 'crew=' + uuid(1));
  assert.equal(C.paramsFor('failed', uuid(2)), 'status=failed&crew=' + uuid(2));
  assert.equal(C.validRow({ crew_id: 'nope', status: 'running' }), false);
  assert.equal(C.taskTitle('', 2), 'Task 3');
  assert.equal(C.fmtMicro(4500), '$0.0045');
  assert.equal(C.fmtMicro(0), '$0', 'a real zero cost');
  assert.equal(C.fmtTokens(15300), '15k');
  assert.equal(C.fmtDuration(65000), '1 min 5 s');
});

test('the list pages by cursor under a status filter the server applies', async () => {
  const fake = new FakeAgnostic();
  for (let n = 1; n <= C.PAGE_SIZE + 5; n++) fake.addCrew(n, n % 5 === 0 ? 'running' : 'completed');
  const list = new C.CrewList(hostFor(fake));
  assert.equal(await list.load('all'), true);
  assert.equal(list.crews.length, C.PAGE_SIZE, 'a page');
  assert.equal(list.crews[0].crew_id, uuid(C.PAGE_SIZE + 5), 'newest first');
  assert.ok(list.next, 'with a cursor');
  assert.equal(list.scope, 'acme');
  await list.more();
  assert.equal(list.crews.length, C.PAGE_SIZE + 5, 'and the rest');
  assert.equal(list.next, null);
  assert.equal(new Set(list.crews.map((c) => c.crew_id)).size, list.crews.length, 'once each');

  await list.load('active');
  assert.match(fake.calls.at(-1).path, /[?&]status=active(&|$)/, 'the filter is the server\'s');
  assert.ok(list.crews.every((c) => c.status === 'running'));
  assert.equal(list.crews.length, 11);
  assert.equal(list.hasActive(), true);

  // A crew finishes: the refresh drops it from the active filter.
  fake.crews.find((c) => c.crew_id === uuid(5)).status = 'completed';
  await list.refresh();
  assert.equal(list.crews.some((c) => c.crew_id === uuid(5)), false);
  assert.equal(list.crews.length, 10);

  // A load answered after a newer one began is dropped.
  const slow = list.load('failed');
  const fast = list.load('completed');
  await Promise.all([slow, fast]);
  assert.equal(list.filter, 'completed');
  assert.ok(list.crews.every((c) => c.status === 'completed'));
});

test('a listing the server refuses says why', async () => {
  const fake = new FakeAgnostic();
  fake.request = () => Promise.resolve({ status: 401, data: { error: 'missing credentials' } });
  const list = new C.CrewList(hostFor(fake));
  assert.equal(await list.load(), false);
  assert.equal(list.error, 'Sign in to see your crews.');
});

test('an open crew: plan, progress by cursor, then the results and what they cost', async () => {
  const fake = new FakeAgnostic();
  const id = fake.addCrew(1, 'pending', { tasks_submitted: 2 });
  fake.plans.set(id, { crew_id: id, name: 'crew 1', process: 'parallel', max_concurrency: 2, agents: [],
    tasks: [{ task_id: 't-a', index: 0, description: 'Read the logs\nall of them', priority: 'normal', dependencies: [] },
            { task_id: 't-b', index: 1, description: 'Write the report', priority: 'high', dependencies: [0] }] });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  assert.equal(d.tasks.length, 2, 'the plan\'s tasks');
  assert.equal(d.tasks[0].title, 'Read the logs all of them');
  assert.deepEqual([...d.tasks[1].deps], [0]);
  assert.equal(d.waiting(), true);

  fake.status.set(id, 'running');
  fake.emit(id, 'crew_started', { task_count: 2 });
  fake.emit(id, 'task_started', { task_id: 't-a', agent: 'reader' });
  await tick(20);
  assert.equal(d.status, 'running');
  assert.equal(d.tasks[0].status, 'running');
  assert.equal(d.tasks[0].agent, 'reader');

  fake.emit(id, 'task_completed', { task_id: 't-a', status: 'completed' });
  fake.emit(id, 'token', { task_id: 't-b', token: 'x' });
  fake.emit(id, 'task_started', { task_id: 't-b' });
  fake.emit(id, 'task_completed', { task_id: 't-b', status: 'completed' });
  fake.emit(id, 'crew_completed', { status: 'completed', wall_ms: 1500 });
  Object.assign(fake.docs.get(id), {
    status: 'completed', started_at: 2000, finished_at: 3500, engine_mode: 'live',
    results: [{ task_id: 't-a', status: 'completed', output: 'logs read', agent_key: 'reader', usage: { total_tokens: 100, cost_micro_usd: 300, duration_ms: 800 } },
              { task_id: 't-b', status: 'completed', output: 'report', agent_key: 'writer', usage: { total_tokens: 50, duration_ms: 700 } }],
    usage: { total_tokens: 150, metered_tasks: 2, costed_tasks: 1, cost_micro_usd: 300 },
  });
  fake.status.set(id, 'completed');
  await tick(30);
  assert.equal(d.waiting(), false, 'finished');
  assert.equal(d.finalRead, true, 'and read once more for its results');
  assert.equal(d.tasks[0].output, 'logs read');
  assert.equal(d.tasks[1].usage.total_tokens, 50);
  assert.equal(d.tasks[0].agent, 'reader', 'the result names the agent the event did');
  assert.equal(d.tasks[1].agent, 'writer', 'and one whose task_started named none (agnostic 0.1.15)');
  assert.equal(d.tokens, 1, 'token events are counted, not listed');
  assert.ok(d.events.some((e) => e.text.startsWith('crew completed')));
  const s = d.summary();
  assert.equal(s.tokens, 150);
  assert.equal(s.cost, 300);
  assert.equal(s.done, 2);
  assert.equal(s.took, 1500);
  assert.equal(s.process, 'parallel');
  const polls = fake.calls.filter((c) => c.path.includes('/events')).length;
  await tick(30);
  assert.equal(fake.calls.filter((c) => c.path.includes('/events')).length, polls, 'and it stops polling');
});

test('events that left the window are counted, and the outcome settles their tasks', async () => {
  // H3: a reader that falls behind the server's window is told how far (`missed`) and gets
  // what is still held, from the oldest. Nothing mid-run can recover the events it lost —
  // the crew's own document carries no task results until it ends — so the task they were
  // about stays as last seen until the final read settles it.
  const fake = new FakeAgnostic();
  const id = fake.addCrew(5, 'running');
  fake.plans.set(id, { crew_id: id, process: 'sequential', agents: [],
    tasks: [{ task_id: 't-a', index: 0, description: 'one', dependencies: [] },
            { task_id: 't-b', index: 1, description: 'two', dependencies: [] }] });
  fake.emit(id, 'crew_started', { task_count: 2 });
  fake.emit(id, 'task_started', { task_id: 't-a' });
  fake.emit(id, 'task_completed', { task_id: 't-a', status: 'completed' });
  fake.emit(id, 'task_started', { task_id: 't-b' });
  fake.oldest.set(id, 4);
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  assert.equal(d.missed, 3, 'the three events that left the window are counted');
  assert.equal(d.tasks[0].status, 'pending', 'the task they were about is stale mid-run');
  assert.equal(d.tasks[1].status, 'running', 'what was still held is applied');
  assert.equal(d.events.length, 1, 'and only it is listed');
  await tick(15);
  const evCalls = fake.calls.filter((c) => c.path.includes('/events'));
  assert.ok(evCalls.length >= 2);
  assert.match(evCalls[1].path, /[?&]after=4(&|$)/, 'the reader goes on from the window, not from 0');

  fake.emit(id, 'task_completed', { task_id: 't-b', status: 'completed' });
  fake.emit(id, 'crew_completed', { status: 'completed' });
  Object.assign(fake.docs.get(id), { status: 'completed',
    results: [{ task_id: 't-a', status: 'completed', output: 'a' }, { task_id: 't-b', status: 'completed', output: 'b' }] });
  fake.status.set(id, 'completed');
  await tick(30);
  assert.equal(d.waiting(), false);
  assert.equal(d.finalRead, true, 'the end is read once more');
  assert.equal(d.tasks[0].status, 'completed', 'which settles the task whose events were missed');
  assert.equal(d.tasks[0].output, 'a');
  assert.equal(d.missed, 3, 'and the gap is counted once, not again on every later poll');
});

test('cost is shown only when a call was priced; tokens only when metered', async () => {
  const fake = new FakeAgnostic();
  const id = fake.addCrew(2, 'completed');
  Object.assign(fake.docs.get(id), { usage: { total_tokens: 0, metered_tasks: 0, costed_tasks: 0 }, engine_mode: 'placeholder' });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  const s = d.summary();
  assert.equal(s.tokens, null, 'nothing metered is not zero tokens');
  assert.equal(s.cost, null, 'nothing priced is not $0');
  assert.equal(s.mode, 'placeholder');
  assert.equal(d.planNote.includes('no longer held'), true, 'a crew with no plan says why');
});

test('a crew\'s target is shown, a task\'s own beside it, and so is an answer out of shape', async () => {
  const fake = new FakeAgnostic();
  const id = fake.addCrew(1, 'running', { target: { url: 'https://crew.example/app' } });
  fake.plans.set(id, { crew_id: id, process: 'sequential', agents: [], target: { url: 'https://crew.example/app' },
    tasks: [{ task_id: 't-a', index: 0, description: 'Check it', priority: 'normal', dependencies: [], target: { url: 'https://crew.example/app' } },
            { task_id: 't-b', index: 1, description: 'Compare', priority: 'normal', dependencies: [], target: { url: 'https://other.example/' } }] });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  assert.equal(d.summary().target, 'https://crew.example/app', 'the outcome says what it ran against');
  assert.equal(d.tasks[1].target, 'https://other.example/', 'and a task keeps its own');

  Object.assign(fake.docs.get(id), { status: 'completed', results: [
    { task_id: 't-a', status: 'completed', output: '{}', output_valid: true },
    { task_id: 't-b', status: 'failed', output: 'prose', output_valid: false }] });
  fake.status.set(id, 'completed');
  await tick(30);
  assert.equal(d.tasks[0].outputValid, true);
  assert.equal(d.tasks[1].outputValid, false, 'failed, because it never met the shape it declared');
  assert.equal(d.tasks[0].status, 'completed');

  const none = fake.addCrew(2, 'completed');
  fake.plans.set(none, { crew_id: none, process: 'sequential', agents: [], tasks: [] });
  const p = new C.CrewDetail(hostFor(fake), none, { pollMs: 5 });
  await p.start();
  assert.equal(p.summary().target, '', 'a crew with none shows none');
  p.stop && p.stop();
  d.stop && d.stop();
});

test('cancel: the crew stays watched until its last tasks report, and their results show', async () => {
  const fake = new FakeAgnostic();
  const id = fake.addCrew(3, 'running');
  fake.plans.set(id, { crew_id: id, process: 'sequential', agents: [],
    tasks: [{ task_id: 't1', index: 0, description: 'one', dependencies: [] }, { task_id: 't2', index: 1, description: 'two', dependencies: [] }] });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  fake.emit(id, 'task_started', { task_id: 't1' });
  await tick(15);
  const r = await d.cancel();
  assert.equal(r.ok, true);
  assert.equal(d.status, 'cancelled');
  assert.equal(d.waiting(), true, 'still waiting: a task was running');
  // The running task finishes; the engine's last word brings its result.
  fake.emit(id, 'task_completed', { task_id: 't1', status: 'completed' });
  fake.emit(id, 'crew_completed', { status: 'cancelled' });
  fake.docs.get(id).results = [{ task_id: 't1', status: 'completed', output: 'kept' }];
  await tick(40);
  assert.equal(d.waiting(), false);
  assert.equal(d.tasks[0].output, 'kept', 'the finished task\'s result is shown');
  assert.equal(d.tasks[1].status, 'pending', 'and the task that never started says so');
  assert.equal((await d.cancel()).ok, false, 'a finished crew cannot be cancelled again');

  const fake2 = new FakeAgnostic();
  const id2 = fake2.addCrew(4, 'running');
  fake2.cancelAnswer = 409;
  const d2 = new C.CrewDetail(hostFor(fake2), id2, { pollMs: 5 });
  await d2.start();
  assert.equal((await d2.cancel()).message, 'It had already finished.');
  d2.stop();
});

test('a crew a server restart interrupted ends interrupted: filtered, settled, never waited on', async () => {
  // agnostic 0.1.13 (ADR 0013): a crew accepted before a restart that had no outcome answers
  // 200 `interrupted` — terminal, no finished_at, its work lost — where it used to answer 404.
  assert.ok(C.FILTERS.some((f) => f.id === 'interrupted' && f.status === 'interrupted'), 'an Interrupted filter');
  assert.equal(C.paramsFor('interrupted', ''), 'status=interrupted');

  const fake = new FakeAgnostic();
  const id = fake.addCrew(6, 'running', { tasks_submitted: 2 });
  fake.plans.set(id, { crew_id: id, process: 'sequential', agents: [],
    tasks: [{ task_id: 't-a', index: 0, description: 'one', dependencies: [] },
            { task_id: 't-b', index: 1, description: 'two', dependencies: [] }] });
  fake.emit(id, 'crew_started', { task_count: 2 });
  fake.emit(id, 'task_started', { task_id: 't-a' });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  assert.equal(d.waiting(), true, 'watched while it runs');

  // The server restarts: its ledger is gone (events 404) and the crew answers interrupted.
  fake.held.delete(id);
  Object.assign(fake.docs.get(id), { status: 'interrupted', results: [], task_count: 0, tasks_submitted: 2,
    usage: { total_tokens: 0, metered_tasks: 0, costed_tasks: 0 }, interrupted_at: 5000,
    error: "the server restarted before this crew finished; tasks still in progress were lost" });
  fake.crews.find((c) => c.crew_id === id).status = 'interrupted';
  await tick(30);
  assert.equal(d.status, 'interrupted', 'the final read says interrupted');
  assert.equal(d.waiting(), false, '⭐ and it is not waited on: it will never run');
  assert.equal(d.notFound, false, 'it is not "no such crew"');
  const s = d.summary();
  assert.equal(s.took, null, 'no took: the downtime is not run time');
  assert.equal(s.interrupted, 5000, 'when it was declared interrupted');
  assert.match(s.error, /restarted/, 'and the error says why');
  assert.equal(s.tokens, null, 'nothing metered');
  const polls = fake.calls.filter((c) => c.path.includes('/events')).length;
  await tick(20);
  assert.equal(fake.calls.filter((c) => c.path.includes('/events')).length, polls, 'and it stops polling');

  const list = new C.CrewList(hostFor(fake));
  await list.load('interrupted');
  assert.match(fake.calls.at(-1).path, /[?&]status=interrupted(&|$)/, 'the filter is the server\'s');
  assert.deepEqual(list.crews.map((c) => c.crew_id), [id]);
});

test('a crew of another tenant, or none, is not found', async () => {
  const fake = new FakeAgnostic();
  const d = new C.CrewDetail(hostFor(fake), uuid(99), { pollMs: 5 });
  await d.start();
  assert.equal(d.notFound, true);
  assert.match(d.error, /no such crew/);
});

test('the app follows its params, and changes them through the shell', async () => {
  const fake = new FakeAgnostic();
  const a = fake.addCrew(1, 'running');
  fake.addCrew(2, 'failed');
  const host = hostFor(fake, { params: 'status=active&crew=' + a });
  const app = new C.CrewsApp(host, { pollMs: 5 });
  host.connect();
  await tick(10);
  assert.equal(app.state(), 'ready');
  assert.equal(app.list.filter, 'active', 'the filter from the link');
  assert.equal(app.selected, a, 'and the crew');
  assert.ok(app.detail);

  app.go('failed', '');
  assert.deepEqual(host.navigated.at(-1), ['crews', 'status=failed'], 'through the shell, so the URL is a link');
  await tick(10);
  assert.equal(app.list.filter, 'failed');
  assert.equal(app.detail, null, 'and nothing is open');

  host.params = 'crew=not-a-uuid';
  app.applyParams(false);
  assert.equal(app.selected, '', 'a malformed crew id opens nothing');
  assert.equal(app.list.filter, 'all', 'an absent filter is all');

  // Without the shell's navigation the view applies the change itself.
  const h2 = hostFor(fake, { navigate: false });
  const app2 = new C.CrewsApp(h2, { pollMs: 5 });
  h2.connect();
  app2.go('all', a);
  assert.equal(app2.selected, a);
  if (app2.detail) app2.detail.stop();
  if (app.detail) app.detail.stop();
});

test('cancel is offered only to a role that may write, with crews:write', () => {
  const fake = new FakeAgnostic();
  assert.equal(new C.CrewsApp(hostFor(fake)).mayCancel(), true);
  assert.equal(new C.CrewsApp(hostFor(fake, { role: 'viewer' })).mayCancel(), false);
  assert.equal(new C.CrewsApp(hostFor(fake, { perms: ['crews:read'] })).mayCancel(), false);
  const h = hostFor(fake, { perms: [] });
  const app = new C.CrewsApp(h);
  assert.equal(app.state(), 'forbidden', 'without crews:read it shows nothing');
  h.mode = 'standalone';
  assert.equal(app.state(), 'standalone');
});

/** What the composer needs to be able to start. */
const filled = (over) => Object.assign(C.blankCrew(), { name: 'sweep', members: [{ role: 'QA Manager', context: '', tools: '', lead: false }],
  tasks: [{ description: 'look', expected: '' }] }, over);
const plain = (x) => JSON.parse(JSON.stringify(x));

test('a team goes to the server as a team, with what was left empty left out', () => {
  assert.deepEqual(plain(C.teamCrewBody(filled()).body), { name: 'sweep', team: { members: [{ role: 'QA Manager' }] }, tasks: [{ description: 'look' }] });
  const { body } = C.teamCrewBody(filled({ project: ' airship trials ', process: 'parallel', concurrency: '4', target: 'https://sut.example/',
    members: [{ role: 'A', context: 'edges', tools: 'x, y\nx', lead: true }, { role: '', context: '', tools: '', lead: false }],
    tasks: [{ description: 'one', expected: 'a list' }, { description: '', expected: '' }] }));
  assert.deepEqual(plain(body), { name: 'sweep', team: { members: [{ role: 'A', context: 'edges', tools: ['x', 'y'], lead: true }], project_context: 'airship trials' },
    tasks: [{ description: 'one', expected_output: 'a list' }], process: 'parallel', max_concurrency: 4, target: { url: 'https://sut.example/' } },
    'a row nobody filled in is skipped');
  assert.equal(C.teamCrewBody(filled({ process: 'sequential', concurrency: '4' })).body.max_concurrency, undefined, 'it applies only to parallel, as the door has it');
  assert.equal('agents' in C.teamCrewBody(filled()).body, false, '⭐ never agents beside it: the server refuses both');
});

test('what a person can fix is said before anything is sent', () => {
  const says = (over, re) => assert.match(C.teamCrewBody(filled(over)).error, re);
  says({ name: ' ' }, /needs a name/);
  says({ members: [C.blankCrew().members[0]] }, /at least one role/);
  says({ members: [{ role: '', context: 'edges', tools: '', lead: false }] }, /needs a role/);
  says({ members: [{ role: 'x'.repeat(201), context: '', tools: '', lead: false }] }, /at most 200/);
  says({ members: [{ role: 'r', context: 'x'.repeat(1001), tools: '', lead: false }] }, /at most 1000/);
  says({ members: Array.from({ length: C.TEAM_MAX + 1 }, (_, i) => ({ role: 'r' + i, context: '', tools: '', lead: false })) }, /at most 20/);
  says({ tasks: [C.blankCrew().tasks[0]] }, /at least one task/);
  says({ tasks: [{ description: '', expected: 'a list' }] }, /needs a description/);
  says({ project: 'x'.repeat(2001) }, /at most 2000/);
  says({ process: 'parallel', concurrency: '65' }, /1 to 64/);
  says({ process: 'parallel', concurrency: '1.5' }, /1 to 64/);
});

test('a recommendation is read for what it can safely become', () => {
  const r = C.recommendationOf({ preset: 'quality-lean', reason: 'why', matched: ['test', 7], alternatives: [{ preset: 'x-y', reason: 'a' }, { preset: '../evil', reason: 'b' }, null] });
  assert.equal(r.preset, 'quality-lean');
  assert.deepEqual([...r.matched], ['test'], 'words only');
  assert.deepEqual(plain(r.alternatives.map((a) => a.preset)), ['x-y'], '⭐ a name that would not be a path is not offered');
  assert.equal(C.recommendationOf({ preset: '../evil' }), null);
  assert.equal(C.recommendationOf(null), null);
  const many = C.membersFromPreset({ agents: Array.from({ length: 30 }, (_, i) => ({ role: 'r' + i })).concat([null, { role: '' }]) });
  assert.equal(many.length, C.TEAM_MAX, 'a team holds what the door takes');
  assert.equal(C.membersFromPreset(null).length, 0);
});

test('the composer asks which preset fits, and a preset fills the team', async () => {
  const fake = new FakeAgnostic();
  const c = new C.CrewComposer(hostFor(fake));
  assert.equal(await c.suggest(), null, 'nothing to go on is not worth asking');
  assert.match(c.suggestError, /Say what the crew is for/);
  assert.equal(fake.calls.length, 0, 'and nothing was asked');
  c.fields.about = 'regression tests';
  const s = await c.suggest();
  assert.equal(s.preset, 'quality-lean');
  assert.deepEqual(plain(fake.calls.at(-1).body), { description: 'regression tests' });
  c.fields.members[0].role = 'typed by hand';
  assert.equal(await c.usePreset('quality-lean'), true);
  assert.deepEqual(plain(c.fields.members.map((m) => m.role)), ['QA Manager', 'QA Engineer'], '⭐ its roles, which the door matches to its agents');
  assert.equal(c.used, 'quality-lean');
  assert.equal(await c.usePreset('no-such'), false);
  assert.match(c.suggestError, /Could not read that preset/);
  assert.equal(c.fields.members.length, 2, 'and what was there stays');
  assert.equal(await c.usePreset('../x'), false);
  fake.recommendation = { preset: '../evil' };
  assert.equal(await c.suggest(), null);
  assert.match(c.suggestError, /Could not ask/);
});

test('the about text does not go with the crew', () => {
  const b = C.teamCrewBody(filled({ about: 'secret plans' })).body;
  assert.equal(JSON.stringify(b).includes('secret plans'), false, '⭐ what it is for was asked of the table, not the model');
});

test('a crew started twice is one crew: a retry keeps its key, changed words get another', async () => {
  const fake = new FakeAgnostic();
  const c = new C.CrewComposer(hostFor(fake));
  Object.assign(c.fields, filled());
  const a = await c.submit();
  const key = fake.calls.at(-1).opts.idempotencyKey;
  assert.match(key, /^crews-[a-z0-9]{16}$/);
  const b = await c.submit();
  assert.equal(b.id, a.id, '⭐ the same words, after a lost answer, find the crew they started');
  assert.equal(fake.calls.at(-1).opts.idempotencyKey, key);
  c.fields.name = 'another';
  await c.submit();
  assert.notEqual(fake.calls.at(-1).opts.idempotencyKey, key, '⭐ changed words are another crew: one key over two bodies is refused');
});

test('a refused crew keeps what was written, and says why', async () => {
  const fake = new FakeAgnostic();
  const h = hostFor(fake);
  const app = new C.CrewsApp(h, { pollMs: 5 });
  h.connect();
  await tick(5);
  app.compose();
  Object.assign(app.composer.fields, filled({ target: 'https://not-listed.example/' }));
  fake.submitAnswer = { status: 403, data: { error: 'this host is not one this deployment may test (AGNOSTIC_TARGET_HOSTS)' } };
  const r = await app.start();
  assert.equal(r.ok, false);
  assert.match(app.composer.error, /AGNOSTIC_TARGET_HOSTS/, '⭐ the server\'s words');
  assert.equal(app.composing, true, 'the form stays');
  assert.equal(app.composer.fields.target, 'https://not-listed.example/', 'with what was typed');
  fake.submitAnswer = { status: 403, data: null };
  await app.start();
  assert.match(app.composer.error, /Your role cannot start crews/);
  app.closeComposer();
  assert.equal(app.composer, null);
  assert.equal(app.composing, false);
});

test('starting a crew opens it, and the plan says who the team became', async () => {
  const fake = new FakeAgnostic();
  const h = hostFor(fake, { params: 'status=failed' });
  const app = new C.CrewsApp(h, { pollMs: 5 });
  h.connect();
  await tick(5);
  app.compose();
  assert.equal(app.composing, true);
  Object.assign(app.composer.fields, filled());
  const r = await app.start();
  assert.equal(r.ok, true);
  assert.equal(app.composer, null, 'the draft is done with');
  assert.equal(app.composing, false);
  await tick(10);
  assert.deepEqual(h.navigated.at(-1), ['crews', 'crew=' + r.id], '⭐ under All: under Failed a new crew would not be listed');
  assert.equal(app.selected, r.id);
  assert.equal(app.detail.agents()[0].role, 'QA Manager', '⭐ who it became');
  app.detail.stop();
});

test('a draft survives looking at another crew', async () => {
  const fake = new FakeAgnostic();
  const a = fake.addCrew(1, 'completed');
  const h = hostFor(fake);
  const app = new C.CrewsApp(h, { pollMs: 5 });
  h.connect();
  await tick(5);
  app.compose();
  app.composer.fields.name = 'half done';
  app.go('all', a);
  await tick(10);
  assert.equal(app.composing, false, 'the crew shows');
  app.compose();
  assert.equal(app.composer.fields.name, 'half done', '⭐ and the draft is still there');
  if (app.detail) app.detail.stop();
});

test('starting is for a role that may write, and asking needs the preset library', () => {
  const fake = new FakeAgnostic();
  const on = new C.CrewsApp(hostFor(fake, { perms: ['crews:read', 'crews:write', 'presets:read'] }));
  assert.equal(on.mayStart(), true);
  assert.equal(on.mayAsk(), true);
  const viewer = new C.CrewsApp(hostFor(fake, { role: 'viewer' }));
  assert.equal(viewer.mayStart(), false);
  viewer.compose();
  assert.equal(viewer.composer, null, '⭐ a viewer gets no composer');
  assert.equal(new C.CrewsApp(hostFor(fake, { perms: ['crews:read'] })).mayStart(), false);
  assert.equal(new C.CrewsApp(hostFor(fake, { perms: ['crews:read', 'crews:write'] })).mayAsk(), false);
});

test('a plan with no agents shows none', () => {
  const d = new C.CrewDetail(hostFor(new FakeAgnostic()), uuid(1));
  assert.equal(d.agents().length, 0);
  d.plan = { agents: [{ key: 'a' }, { role: 'no key' }, null, 7] };
  assert.equal(d.agents().length, 1);
});

test('a task\'s tool calls: how each ended, what it was given and what it answered (0.4.6)', () => {
  const calls = C.toolCallsOf([
    { id: 'c1', tool: 'risk_scoring', arguments: { items: [] }, effect: 'committed', success: true, result: { count: 1 } },
    { id: 'c2', tool: 'flaky_tests', arguments: {}, effect: 'unknown', success: false, error: 'runs: is required' },
    { id: 'c3', tool: 'load_testing', effect: 'none', success: false, error: 'tool call refused: not the task\'s target' },
    { id: 'c4', tool: 'unknown_tool', asked_for: 'RiskScorer', effect: 'none', success: false, error: 'no such tool' },
    { id: 'c5', tool: 'quality_trend', success: true, result: 'x'.repeat(9000), flagged: true, held_back: true },
    null, 'junk', [1], { success: 'yes', tool: 7 },
  ]);
  assert.equal(calls.length, 6, 'a record that is no object is left out');
  assert.deepEqual([...calls.map((c) => c.status)], ['ok', 'error', 'refused', 'refused', 'ok', 'error'],
    'answered, failed, or never started; and a success that is no boolean is no success');
  assert.equal(calls[0].args.includes('"items"'), true, 'the arguments, as JSON');
  assert.equal(calls[0].result.includes('"count": 1'), true, 'and the answer, indented');
  assert.equal(calls[1].result, '', 'a failure shows no answer');
  assert.equal(calls[1].error, 'runs: is required', 'but its error');
  assert.equal(calls[3].asked, 'RiskScorer', 'what the model asked for, when it is not what ran');
  assert.equal(calls[0].asked, '', 'and nothing when it is');
  assert.equal(calls[4].result.length, 8000, 'a long answer is cut');
  assert.equal(calls[4].flagged && calls[4].heldBack, true, 'the scan\'s flags');
  assert.equal(calls[5].tool, 'unknown_tool', 'a tool of no name is the engine\'s word for one');
  assert.equal(C.toolCallsOf(undefined).length, 0, 'none is none');
  assert.equal(C.fmtJson({ a: 1 }, 100), '{\n  "a": 1\n}');
  assert.equal(C.fmtJson('abcdef', 4), 'abc…');
});

test('the crew view folds each result\'s tool calls in, and the feed says what was called', async () => {
  const fake = new FakeAgnostic();
  const id = fake.addCrew(7, 'running');
  fake.plans.set(id, { crew_id: id, process: 'sequential', agents: [],
    tasks: [{ task_id: 't-a', index: 0, description: 'Score the risks', priority: 'normal', dependencies: [] }] });
  const d = new C.CrewDetail(hostFor(fake), id, { pollMs: 5 });
  await d.start();
  fake.emit(id, 'tool_call_started', { task_id: 't-a', call_id: 'c1', tool: 'risk_scoring' });
  fake.emit(id, 'tool_call_completed', { task_id: 't-a', call_id: 'c1', tool: 'risk_scoring', status: 'ok' });
  await tick(20);
  assert.ok(d.events.some((e) => e.text === 'tool · risk_scoring · calls · Score the risks'), 'a call starting');
  assert.ok(d.events.some((e) => e.text === 'tool · risk_scoring · ok · Score the risks'), 'and how it ended');
  Object.assign(fake.docs.get(id), { status: 'completed', results: [{ task_id: 't-a', status: 'completed', output: 'done',
    tool_calls: [{ id: 'c1', tool: 'risk_scoring', arguments: {}, effect: 'committed', success: true, result: { count: 2 } }],
    tool_calls_dropped: 3 }] });
  fake.status.set(id, 'completed');
  await tick(30);
  assert.equal(d.tasks[0].toolCalls.length, 1, '⭐ the result\'s calls are the task\'s');
  assert.equal(d.tasks[0].toolCalls[0].status, 'ok');
  assert.equal(d.tasks[0].toolsDropped, 3, 'and how many it asked for past a turn\'s limit');
  d.stop && d.stop();
});
