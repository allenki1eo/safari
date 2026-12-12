import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createClient } from '@libsql/client';
import {
  NAME_MAX,
  TOP_LIMIT,
  handleScoreRequest,
  nameKey,
  resetLeaderboardClient,
  setLeaderboardClock,
  validateSubmission,
  hashToken,
} from './leaderboard.js';
import { leaveDecision, runnerName, scoreSavePlan } from '../app/ui/leaderboard.js';

// a distinct device secret per fake player
const tok = (n) => String(n).padStart(2, '0').repeat(32).slice(0, 64).replace(/[^a-f0-9]/g, 'a');
const T = { juma: tok(11), neema: tok(22), amani: tok(33), kito: tok(44), thief: tok(55), hanki: tok(66) };

/** Runs `fn` against a fresh file database, restoring the environment afterwards. */
async function withDb(fn, seed) {
  const dir = mkdtempSync(join(tmpdir(), 'kimbia-lb-'));
  const prevUrl = process.env.TURSO_DATABASE_URL;
  const prevToken = process.env.TURSO_AUTH_TOKEN;
  delete process.env.TURSO_AUTH_TOKEN;
  const url = `file:${join(dir, 'scores.db')}`;
  try {
    if (seed) {
      // simulate the original per-run table before players existed
      const c = createClient({ url });
      await c.executeMultiple(readFileSync(new URL('../migrations/001_scores.sql', import.meta.url), 'utf8'));
      await seed(c);
      c.close();
    }
    process.env.TURSO_DATABASE_URL = url;
    resetLeaderboardClient();
    await fn();
  } finally {
    if (prevUrl == null) delete process.env.TURSO_DATABASE_URL;
    else process.env.TURSO_DATABASE_URL = prevUrl;
    if (prevToken == null) delete process.env.TURSO_AUTH_TOKEN;
    else process.env.TURSO_AUTH_TOKEN = prevToken;
    resetLeaderboardClient();
    setLeaderboardClock();
    rmSync(dir, { recursive: true, force: true });
  }
}

const post = (body) => handleScoreRequest('POST', body);

test('rejects bad names, scores and tokens and drops a client rank', () => {
  const token = T.juma;
  assert.equal(validateSubmission(null).ok, false);
  assert.match(validateSubmission({ name: 'Zuri', score: 1 }).error, /token/);
  assert.match(validateSubmission({ token: 'abc', name: 'Zuri', score: 1 }).error, /token/);
  assert.equal(validateSubmission({ token, name: '   ', score: 1 }).ok, false);
  assert.equal(validateSubmission({ token, name: 'A'.repeat(NAME_MAX + 1), score: 1 }).ok, false);
  assert.equal(validateSubmission({ token, name: 'Zuri', score: -1 }).ok, false);
  assert.equal(validateSubmission({ token, name: 'Zuri', score: 1.5 }).ok, false);
  assert.equal(validateSubmission({ token, name: 'Zuri', score: '12abc' }).ok, false);
  assert.equal(validateSubmission({ token, name: 'Zuri', score: 10, distance: -5 }).ok, false);
  assert.match(validateSubmission({ token, name: 'Zuri', score: 10, runner: 'nope' }).error, /Runner/);

  const ok = validateSubmission({ token, name: '  Zuri\n', score: '1200', distance: 80, chapter: 7, runner: 'neema', rank: 1, id: 99 });
  assert.equal(ok.ok, true);
  assert.equal(ok.value.name, 'Zuri');
  assert.equal(ok.value.score, 1200);
  assert.equal(ok.value.chapter, 7, 'all eight journey regions are valid');
  assert.equal(ok.value.rank, undefined);
  assert.equal(ok.value.id, undefined);
});

test('name keys ignore case and spacing', () => {
  assert.equal(nameKey('Zuri'), nameKey('  ZURI '));
  assert.equal(nameKey('Mama  Neema'), nameKey('mama neema'));
  assert.notEqual(nameKey('Zuri'), nameKey('Zuri2'));
});

test('the browser module never mentions Turso credentials', () => {
  const client = readFileSync(new URL('../app/ui/leaderboard.js', import.meta.url), 'utf8');
  const api = readFileSync(new URL('../app/ui/ui.js', import.meta.url), 'utf8');
  for (const source of [client, api]) {
    assert.equal(source.includes('TURSO_'), false);
    assert.equal(source.includes('@libsql'), false);
    assert.equal(source.includes('authToken'), false);
  }
});

test('a finished run is saved from the stored name, or the card asks before anyone can leave', () => {
  assert.deepEqual(scoreSavePlan('  Allen '), { action: 'save', name: 'Allen' });
  assert.deepEqual(scoreSavePlan(''), { action: 'ask' });
  assert.deepEqual(scoreSavePlan('   '), { action: 'ask' });
  assert.equal(runnerName('A'.repeat(NAME_MAX) + 'x'), '');

  assert.deepEqual(
    leaveDecision({ alreadySaved: false, savedName: '', typedName: '' }),
    { action: 'ask' },
  );
  assert.deepEqual(
    leaveDecision({ alreadySaved: false, savedName: '', typedName: '  Zuri ' }),
    { action: 'save', name: 'Zuri' },
  );
  assert.deepEqual(
    leaveDecision({ alreadySaved: false, savedName: 'Juma', typedName: '' }),
    { action: 'save', name: 'Juma' },
  );
  assert.deepEqual(
    leaveDecision({ alreadySaved: true, savedName: 'Juma', typedName: '' }),
    { action: 'leave' },
  );

  const ui = readFileSync(new URL('../app/ui/ui.js', import.meta.url), 'utf8');
  assert.match(ui, /recordFinishedRun\(el, run\)/);
  assert.match(ui, /scoreSavePlan\(save\.name\)/);
  assert.match(ui, /leaveResults\(el, run, act\)/);
  assert.doesNotMatch(ui, /if \(act === 'again'\) \{\s*el\.remove\(\)/);
});

test('answers 503 until storage is configured', async () => {
  const prev = process.env.TURSO_DATABASE_URL;
  delete process.env.TURSO_DATABASE_URL;
  resetLeaderboardClient();
  try {
    assert.equal((await handleScoreRequest('GET')).status, 503);
  } finally {
    if (prev != null) process.env.TURSO_DATABASE_URL = prev;
    resetLeaderboardClient();
  }
});

test('one row per player: only a better run replaces their best', () => withDb(async () => {
  assert.deepEqual((await handleScoreRequest('GET')).body.top, []);

  const first = await post({ token: T.juma, name: 'Juma', score: 50, distance: 20, runner: 'juma', rank: 1 });
  assert.equal(first.status, 200);
  assert.equal(first.body.entry.rank, 1);
  assert.equal(first.body.entry.improved, true);

  const worse = await post({ token: T.juma, name: 'Juma', score: 30, distance: 10 });
  assert.equal(worse.body.entry.improved, false);
  assert.equal(worse.body.entry.score, 50, 'best score is kept');
  assert.equal(worse.body.entry.run, 30);

  const better = await post({ token: T.juma, name: 'Juma', score: 900, distance: 300, chapter: 2 });
  assert.equal(better.body.entry.improved, true);
  assert.equal(better.body.entry.score, 900);
  assert.equal(better.body.entry.chapter, 2);

  const board = (await handleScoreRequest('GET')).body.top;
  assert.equal(board.filter((r) => r.name === 'Juma').length, 1, 'no duplicate rows for one player');
  assert.equal(board[0].score, 900);
}));

test('names are unique and belong to their device', () => withDb(async () => {
  await post({ token: T.neema, name: 'Neema', score: 5000 });

  const steal = await post({ token: T.thief, name: 'neema', score: 999999 });
  assert.equal(steal.status, 409);
  assert.equal(steal.body.code, 'NAME_TAKEN');

  const stealSpaced = await post({ token: T.thief, name: ' NEEMA ', score: 1 });
  assert.equal(stealSpaced.status, 409);

  const top = (await handleScoreRequest('GET')).body.top;
  assert.equal(top.length, 1);
  assert.equal(top[0].score, 5000, 'a thief cannot post under someone else\'s name');

  // the owner can change capitalisation, or rename to a free name and keep their best
  const caps = await post({ token: T.neema, name: 'NEEMA', score: 0 });
  assert.equal(caps.body.entry.name, 'NEEMA');
  const renamed = await post({ token: T.neema, name: 'Neema the Swift', score: 0 });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.entry.score, 5000);
  // and the old name is free again
  assert.equal((await post({ token: T.thief, name: 'Neema', score: 10 })).status, 200);

  // a player can't rename onto a name somebody else holds
  assert.equal((await post({ token: T.neema, name: 'neema', score: 0 })).status, 409);
}));

test('ties go to whoever got there first, and the board is capped', () => withDb(async () => {
  await post({ token: T.neema, name: 'Neema', score: 5000 });
  const tie = await post({ token: T.amani, name: 'Amani', score: 5000 });
  assert.equal(tie.body.entry.rank, 2, 'an earlier equal score stays ahead');

  for (let i = 0; i < TOP_LIMIT; i++) {
    const t = (1000 + i).toString(16).padStart(64, 'b');
    assert.equal((await post({ token: t, name: `R${i}`, score: i + 1 })).status, 200);
  }
  const board = (await handleScoreRequest('GET')).body.top;
  assert.equal(board.length, TOP_LIMIT);
  const scores = board.map((r) => r.score);
  assert.deepEqual(scores, [...scores].sort((a, b) => b - a));

  const buried = await post({ token: T.kito, name: 'Kito', score: 1, runner: 'kito' });
  assert.equal(buried.body.entry.rank > TOP_LIMIT, true);
  assert.equal(buried.body.top.some((r) => r.name === 'Kito'), false);

  // a name claimed without a score (e.g. from Settings) stays off the board
  const quiet = await post({ token: T.juma, name: 'Juma', score: 0 });
  assert.equal(quiet.body.entry.rank, null);
}));

test('old per-run rows fold into one player each, claimable by the first device', () => withDb(async () => {
  const top = (await handleScoreRequest('GET')).body.top;
  assert.deepEqual(top.map((r) => [r.name, r.score]), [['Hanki', 3426], ['probe', 1]]);

  // Hanki's device posts under the same name: it claims the folded row and keeps the best
  const claim = await post({ token: T.hanki, name: 'Hanki', score: 1200 });
  assert.equal(claim.status, 200);
  assert.equal(claim.body.entry.score, 3426);
  assert.equal(claim.body.entry.improved, false);
  assert.equal(claim.body.top.filter((r) => r.name === 'Hanki').length, 1);

  // nobody else can take it now
  assert.equal((await post({ token: T.thief, name: 'hanki', score: 9 })).status, 409);

  // re-running the migration on a later cold start doesn't resurrect duplicates
  resetLeaderboardClient();
  const again = (await handleScoreRequest('GET')).body.top;
  assert.equal(again.filter((r) => r.name.toLowerCase() === 'hanki').length, 1);
}, async (c) => {
  await c.execute("INSERT INTO scores (name, score, distance, seeds) VALUES ('Hanki', 200, 46, 4)");
  await c.execute("INSERT INTO scores (name, score, distance, seeds) VALUES ('Hanki', 3426, 432, 132)");
  await c.execute("INSERT INTO scores (name, score, distance, seeds) VALUES ('probe', 1, 1, 0)");
}));

test('today\'s board resets at midnight in Dar and yesterday\'s best is the only ghost', () => withDb(async () => {
  // 23:30 in Dar es Salaam on 4 Oct 2026
  setLeaderboardClock(() => new Date('2026-10-04T20:30:00Z'));
  const juma = await post({ token: T.juma, name: 'Juma', score: 800, distance: 200, duration: 40, runner: 'juma' });
  assert.equal(juma.status, 200);
  assert.equal(juma.body.daily.day, '2026-10-04');
  assert.equal(juma.body.daily.rank, 1);
  assert.equal(juma.body.entry.rank, 1, 'all-time rank is unchanged');

  const worse = await post({ token: T.juma, name: 'Juma', score: 100, distance: 20, duration: 5 });
  assert.equal(worse.body.entry.score, 800);
  const kept = await handleScoreRequest('GET', undefined, { board: 'daily' });
  assert.equal(kept.body.top[0].score, 800);
  assert.equal(kept.body.top[0].distance, 200, 'today\'s ghost keeps the better run');

  await post({ token: T.neema, name: 'Neema', score: 500, distance: 90, duration: 20 });
  const today = await handleScoreRequest('GET', undefined, { board: 'daily' });
  assert.equal(today.body.day, '2026-10-04');
  assert.deepEqual(today.body.top.map((row) => row.name), ['Juma', 'Neema']);
  assert.equal(today.body.yesterday, null, 'no ghost until a previous day has a real run');

  // 00:30 in Dar on 5 Oct — the daily board is empty and Juma is yesterday's ghost
  setLeaderboardClock(() => new Date('2026-10-04T21:30:00Z'));
  const rolled = await handleScoreRequest('GET', undefined, { board: 'daily' });
  assert.equal(rolled.body.day, '2026-10-05');
  assert.deepEqual(rolled.body.top, []);
  assert.deepEqual(rolled.body.yesterday, {
    name: 'Juma', score: 800, distance: 200, duration: 40, runner: 'juma',
  });

  const quiet = await post({ token: T.amani, name: 'Amani', score: 0 });
  assert.equal(quiet.body.daily, null, 'claiming a name does not enter today\'s board');

  const all = await handleScoreRequest('GET');
  assert.deepEqual(all.body.top.map((row) => row.name), ['Juma', 'Neema']);
}));

/* ------------------------------------------------------------ challenges */
import { handleChallengeRequest, OPEN_TTL, TAKEN_TTL } from './challenges.js';
import { GhostRecorder } from '../app/game/ghostTrack.js';

const chPost = (body) => handleChallengeRequest('POST', body);
const chGet = (id) => handleChallengeRequest('GET', undefined, { id });

function track() {
  const r = new GhostRecorder();
  for (let t = 0; t <= 3; t += 1 / 60) r.sample(t, t * 15, Math.sin(t) * 2.5, t > 1 && t < 1.5 ? 1.2 : 0, t > 1 && t < 1.5 ? 'jump' : 'run');
  return r.encode();
}

const host = (over = {}) => ({
  action: 'create', token: T.juma, name: 'Juma', runner: 'juma', score: 5000, distance: 700, duration: 50,
  startRegion: 2, route: 'r1a2b3c', track: track(), stake: 100, ...over,
});

test('a challenge stores the route and the shadow-runner recording', async () => {
  await withDb(async () => {
    const made = await chPost(host());
    assert.equal(made.status, 200);
    assert.match(made.body.id, /^[a-z0-9]{8}$/);
    const got = await chGet(made.body.id);
    assert.equal(got.status, 200);
    assert.equal(got.body.challenge.route, 'r1a2b3c');
    assert.equal(got.body.challenge.name, 'Juma');
    assert.equal(got.body.challenge.stake, 100);
    assert.equal(got.body.challenge.track, host().track);
    assert.equal(got.body.challenge.status, 'open');
    assert.equal(JSON.stringify(got.body).includes('hash'), false);
    assert.equal((await chGet('nope')).status, 400);
    assert.equal((await chPost(host({ route: 'drop table' }))).status, 400);
    assert.equal((await chPost(host({ stake: 999999 }))).status, 400);
    assert.equal((await chPost(host({ track: 'not*a*track' }))).status, 400);
    assert.equal((await chPost(host({ name: '' }))).status, 400);
  });
});

test('the first friend locks the bet, and the higher score takes the pot', async () => {
  await withDb(async () => {
    const { id } = (await chPost(host())).body;
    assert.equal((await chPost({ action: 'accept', token: T.juma, id, name: 'Juma' })).body.code, 'OWN');
    const ok = await chPost({ action: 'accept', token: T.neema, id, name: 'Neema' });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.stake, 100);
    assert.equal((await chPost({ action: 'accept', token: T.kito, id, name: 'Kito' })).body.code, 'TAKEN');
    assert.equal((await chPost({ action: 'finish', token: T.kito, id, score: 9 })).status, 409);
    const fin = await chPost({ action: 'finish', token: T.neema, id, score: 7000 });
    assert.deepEqual(fin.body, { winner: 'rival', pot: 200, hostName: 'Juma', hostScore: 5000 });
    // finishing twice changes nothing
    assert.equal((await chPost({ action: 'finish', token: T.neema, id, score: 1 })).body.winner, 'rival');
    // the host hears they lost, once, and is paid nothing
    const col = await chPost({ action: 'collect', token: T.juma });
    assert.deepEqual(col.body.payouts.map((p) => [p.kind, p.amount, p.rivalName]), [['lost', 0, 'Neema']]);
    assert.equal((await chPost({ action: 'collect', token: T.juma })).body.payouts.length, 0);
  });
});

test('the host collects a win once; a tie goes to the host', async () => {
  await withDb(async () => {
    const { id } = (await chPost(host())).body;
    await chPost({ action: 'accept', token: T.neema, id, name: 'Neema' });
    assert.equal((await chPost({ action: 'finish', token: T.neema, id, score: 5000 })).body.winner, 'host');
    const col = await chPost({ action: 'collect', token: T.juma });
    assert.deepEqual(col.body.payouts.map((p) => [p.kind, p.amount]), [['won', 200]]);
    assert.equal((await chPost({ action: 'collect', token: T.juma })).body.payouts.length, 0);
  });
});

test('untaken bets are refunded and abandoned ones are forfeited', async () => {
  await withDb(async () => {
    const t0 = Date.parse('2026-10-05T08:00:00Z');
    setLeaderboardClock(() => new Date(t0));
    const open = (await chPost(host())).body.id;
    const taken = (await chPost(host({ stake: 50 }))).body.id;
    const free = (await chPost(host({ stake: 0 }))).body.id;
    await chPost({ action: 'accept', token: T.neema, id: taken, name: 'Neema' });
    assert.equal((await chPost({ action: 'accept', token: T.neema, id: free, name: 'Neema' })).body.code, 'NO_BET');
    assert.equal((await chPost({ action: 'collect', token: T.juma })).body.payouts.length, 0);
    setLeaderboardClock(() => new Date(t0 + TAKEN_TTL + 1000));
    let col = (await chPost({ action: 'collect', token: T.juma })).body.payouts;
    assert.deepEqual(col.map((p) => [p.id, p.kind, p.amount]), [[taken, 'forfeit', 100]]);
    setLeaderboardClock(() => new Date(t0 + OPEN_TTL + 1000));
    col = (await chPost({ action: 'collect', token: T.juma })).body.payouts;
    assert.deepEqual(col.map((p) => [p.id, p.kind, p.amount]), [[open, 'refund', 100]]);
    assert.equal((await chGet(open)).body.challenge.status, 'expired');
    assert.equal((await chGet(free)).body.challenge.status, 'open');
  });
});

/* ------------------------------------------------------------ progress codes */
import { handleTransferRequest, cleanCode, manifestFor, TRANSFER_TTL } from './transfers.js';

test('a progress code carries a save to another browser, for a week', async () => {
  await withDb(async () => {
    const t0 = Date.parse('2026-10-05T08:00:00Z');
    setLeaderboardClock(() => new Date(t0));
    const data = { name: 'Allen', seeds: 1234, playerToken: T.juma, missions: [{ id: 'jumps', n: 15 }] };
    const made = await handleTransferRequest('POST', { action: 'create', data });
    assert.equal(made.status, 200);
    assert.match(made.body.code, /^[A-HJ-NP-Z2-9]{8}$/);
    const pretty = `${made.body.code.slice(0, 4).toLowerCase()}-${made.body.code.slice(4)}`;
    const got = await handleTransferRequest('POST', { action: 'claim', code: pretty });
    assert.deepEqual(got.body.data, data);
    setLeaderboardClock(() => new Date(t0 + TRANSFER_TTL + 1000));
    assert.equal((await handleTransferRequest('POST', { action: 'claim', code: made.body.code })).status, 404);
    assert.equal((await handleTransferRequest('POST', { action: 'claim', code: 'nope' })).status, 400);
    assert.equal((await handleTransferRequest('POST', { action: 'create', data: [1] })).status, 400);
    assert.equal((await handleTransferRequest('POST', { action: 'create', data: { big: 'x'.repeat(40000) } })).status, 400);
    assert.equal(cleanCode('ab0d-2345'), null); // 0 is never used
    assert.deepEqual(manifestFor('ABCD2345', { name: 'K', start_url: '/' }), { name: 'K', start_url: '/?restore=ABCD2345' });
  });
});

/* ------------------------------------------------------------ getting a runner back */
import { handleAccountRequest, LOCK_MS } from './accounts.js';

const acc = (body) => handleAccountRequest('POST', body);
const NEW_PHONE = tok(77);
const SECOND_PHONE = tok(88);

test('a runner protected with a PIN comes back on a new phone with their save', async () => {
  await withDb(async () => {
    setLeaderboardClock(() => new Date(Date.parse('2026-10-05T08:00:00Z')));
    await post({ token: T.hanki, name: 'Gee🥀', score: 77533, distance: 4623 });
    assert.equal((await acc({ action: 'status', token: T.hanki })).body.pin, false);
    assert.equal((await acc({ action: 'setPin', token: T.hanki, pin: '12' })).body.code, 'PIN_FORMAT');
    assert.equal((await acc({ action: 'setPin', token: T.juma, pin: '1234' })).body.code, 'NO_RUNNER');
    const set = await acc({ action: 'setPin', token: T.hanki, pin: '2580', save: { seeds: 2506, name: 'Gee🥀', playerToken: T.hanki } });
    assert.equal(set.status, 200);
    assert.equal((await acc({ action: 'sync', token: T.hanki, save: { seeds: 3000, owned: ['zuri', 'neema'] } })).status, 200);

    // the new phone can't post under the name...
    assert.equal((await post({ token: NEW_PHONE, name: 'Gee🥀', score: 46 })).body.code, 'NAME_TAKEN');
    // ...until it recovers it (the name matches case-insensitively)
    assert.equal((await acc({ action: 'recover', token: NEW_PHONE, name: 'gee🥀', pin: '0000' })).body.code, 'WRONG_PIN');
    const got = await acc({ action: 'recover', token: NEW_PHONE, name: 'gee🥀', pin: '2580' });
    assert.equal(got.status, 200);
    assert.equal(got.body.name, 'Gee🥀');
    assert.deepEqual(got.body.save, { seeds: 3000, owned: ['zuri', 'neema'] });
    assert.equal(JSON.stringify(got.body).includes(T.hanki), false); // device keys never leave
    // both phones now post as Gee
    const p1 = await post({ token: NEW_PHONE, name: 'Gee🥀', score: 90000 });
    assert.equal(p1.status, 200);
    assert.equal(p1.body.entry.score, 90000);
    assert.equal((await post({ token: T.hanki, name: 'Gee🥀', score: 10 })).status, 200);
    assert.equal((await handleScoreRequest('GET', undefined, {})).body.top.filter((r) => r.name === 'Gee🥀').length, 1);
  });
});

test('wrong PINs lock recovery for a while', async () => {
  await withDb(async () => {
    const t0 = Date.parse('2026-10-05T08:00:00Z');
    setLeaderboardClock(() => new Date(t0));
    await post({ token: T.neema, name: 'Neema', score: 500 });
    await acc({ action: 'setPin', token: T.neema, pin: '4321' });
    for (let i = 0; i < 5; i++) await acc({ action: 'recover', token: NEW_PHONE, name: 'Neema', pin: String(1000 + i) });
    assert.equal((await acc({ action: 'recover', token: NEW_PHONE, name: 'Neema', pin: '4321' })).body.code, 'LOCKED');
    setLeaderboardClock(() => new Date(t0 + LOCK_MS + 1000));
    assert.equal((await acc({ action: 'recover', token: NEW_PHONE, name: 'Neema', pin: '4321' })).status, 200);
  });
});

test('a runner who never set a PIN gets back in with a one-time admin code', async () => {
  await withDb(async () => {
    const prev = process.env.KIMBIA_ADMIN_KEY;
    try {
      await post({ token: T.amani, name: 'Ritha', score: 45346 });
      assert.equal((await acc({ action: 'recover', token: NEW_PHONE, name: 'Ritha', pin: '1234' })).body.code, 'NO_PIN');
      delete process.env.KIMBIA_ADMIN_KEY;
      assert.equal((await acc({ action: 'adminCode', adminKey: 'x', name: 'Ritha' })).status, 503);
      process.env.KIMBIA_ADMIN_KEY = 'super-secret-admin-key';
      assert.equal((await acc({ action: 'adminCode', adminKey: 'nope', name: 'Ritha' })).status, 403);
      const issued = await acc({ action: 'adminCode', adminKey: 'super-secret-admin-key', name: 'ritha' });
      assert.match(issued.body.code, /^[A-HJ-NP-Z2-9]{8}$/);
      const code = `${issued.body.code.slice(0, 4)}-${issued.body.code.slice(4).toLowerCase()}`;
      const got = await acc({ action: 'recover', token: NEW_PHONE, name: 'Ritha', pin: code });
      assert.equal(got.status, 200);
      assert.equal(got.body.needsPin, true);
      // the code is spent
      assert.equal((await acc({ action: 'recover', token: SECOND_PHONE, name: 'Ritha', pin: code })).status, 409);
      assert.equal((await post({ token: NEW_PHONE, name: 'Ritha', score: 50000 })).status, 200);
      // and the recovered phone can now set its own PIN
      assert.equal((await acc({ action: 'setPin', token: NEW_PHONE, pin: '9999' })).status, 200);
    } finally {
      if (prev == null) delete process.env.KIMBIA_ADMIN_KEY;
      else process.env.KIMBIA_ADMIN_KEY = prev;
    }
  });
});

test('day, week and month prizes go to the top runners once, on any of their devices', async () => {
  await withDb(async () => {
    const at = (iso) => setLeaderboardClock(() => new Date(iso));
    const run = (token, name, score, extra = {}) =>
      post({ token, name, score, distance: Math.round(score / 10), duration: 120, runner: 'zuri', ...extra });

    // Monday 5 Oct, midday in Dar
    at('2026-10-05T09:00:00Z');
    await run(T.juma, 'Juma', 9000);
    await run(T.neema, 'Neema', 7000);
    await run(T.amani, 'Amani', 5000);
    await run(T.thief, 'Thief', 99_000, { distance: 500_000, duration: 10 }); // impossible pace

    const live = await handleScoreRequest('GET', undefined, { board: 'day' });
    assert.equal(live.status, 200);
    assert.deepEqual(live.body.top.map((r) => r.name), ['Juma', 'Neema', 'Amani'], 'an impossible run is left off');
    assert.equal(live.body.top[0].prize, 1000);
    assert.equal(live.body.endsAt, Date.parse('2026-10-05T21:00:00Z'));

    // Tuesday: Neema has the best run of the week, Kito joins
    at('2026-10-06T09:00:00Z');
    await run(T.neema, 'Neema', 12_000);
    await run(T.kito, 'Kito', 3000);
    const week = await handleScoreRequest('GET', undefined, { board: 'week' });
    assert.equal(week.body.period, '2026-10-05');
    assert.deepEqual(week.body.top.map((r) => [r.name, r.score]), [['Neema', 12_000], ['Juma', 9000], ['Amani', 5000], ['Kito', 3000]]);
    assert.equal(week.body.champion, null);

    // Monday's prizes are ready on Tuesday; each is collected only once
    const juma = await post({ action: 'prizes', token: T.juma });
    assert.deepEqual(juma.body.prizes, [{ kind: 'day', period: '2026-10-05', rank: 1, score: 9000, amount: 1000 }]);
    assert.deepEqual((await post({ action: 'prizes', token: T.juma })).body.prizes, []);
    assert.deepEqual((await post({ action: 'prizes', token: T.thief })).body.prizes, []);
    const today = await handleScoreRequest('GET', undefined, { board: 'day' });
    assert.equal(today.body.champion.name, 'Juma', "yesterday's winner wears the crown");

    // the next Monday: the week has closed. Neema collects on a second device.
    at('2026-10-12T09:00:00Z');
    const db = createClient({ url: process.env.TURSO_DATABASE_URL });
    const neemaId = (await db.execute({ sql: 'SELECT id FROM players WHERE name = ?', args: ['Neema'] })).rows[0].id;
    await db.execute({ sql: 'INSERT INTO player_keys (token_hash, player_id, created_ms) VALUES (?, ?, 0)', args: [hashToken(T.hanki), neemaId] });
    db.close();
    const neema = await post({ action: 'prizes', token: T.hanki });
    assert.deepEqual(
      neema.body.prizes.map((p) => [p.kind, p.rank, p.amount]),
      [['week', 1, 6000], ['day', 1, 1000], ['day', 2, 600]],
      'the week win comes first, then the days (Tuesday is paid even though nobody visited since)',
    );
    const kito = await post({ action: 'prizes', token: T.kito });
    assert.deepEqual(kito.body.prizes.map((p) => [p.kind, p.rank, p.amount]), [['week', 4, 400], ['day', 2, 600]]);
  });
});

test('notifications: subscribe, challenge news, prize news once, evening reminders that back off', async () => {
  const push = await import('./push.js');
  const { handleChallengeRequest } = await import('./challenges.js');
  const prev = { pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY };
  process.env.VAPID_PUBLIC_KEY = 'test-public';
  process.env.VAPID_PRIVATE_KEY = 'test-private';
  const outbox = [];
  push.setPushSender(async (sub, payload) => {
    if (sub.endpoint.includes('gone')) throw Object.assign(new Error('gone'), { statusCode: 410 });
    outbox.push({ to: sub.endpoint, lang: String(sub.lang), ...payload });
  });
  const sub = (name) => ({ endpoint: `https://push.example/${name}`, keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } });
  try {
    await withDb(async () => {
      const at = (iso) => setLeaderboardClock(() => new Date(iso));
      at('2026-10-05T09:00:00Z');
      assert.equal((await push.handlePushRequest('GET')).body.publicKey, 'test-public');
      await post({ token: T.juma, name: 'Juma', score: 9000, distance: 900, duration: 120 });
      await post({ token: T.neema, name: 'Neema', score: 4000, distance: 400, duration: 120 });
      const ok = await push.handlePushRequest('POST', { action: 'subscribe', token: T.juma, subscription: sub('juma') });
      assert.equal(ok.status, 200);
      await push.handlePushRequest('POST', { action: 'subscribe', token: T.neema, subscription: sub('neema'), lang: 'sw' });
      await push.handlePushRequest('POST', { action: 'subscribe', token: T.neema, subscription: sub('neema-gone') });
      assert.equal((await push.handlePushRequest('POST', { action: 'subscribe', token: T.juma, subscription: { endpoint: 'http://x' } })).status, 400);

      // a friend takes Juma's bet, then loses: Juma hears both
      const made = await handleChallengeRequest('POST', { action: 'create', token: T.juma, name: 'Juma', runner: 'zuri', score: 9000, distance: 900, duration: 120, route: 'rabc', stake: 100 });
      assert.equal(made.status, 200, JSON.stringify(made.body));
      await handleChallengeRequest('POST', { action: 'accept', token: T.amani, id: made.body.id, name: 'Amani' });
      await handleChallengeRequest('POST', { action: 'finish', token: T.amani, id: made.body.id, score: 5000 });
      assert.deepEqual(outbox.map((m) => [m.to, m.title]), [
        ['https://push.example/juma', '🎯 Bet taken!'],
        ['https://push.example/juma', '🏆 Amani couldn’t beat you!'],
      ]);
      outbox.length = 0;

      // the evening of the same day: both ran today, so nobody is nagged
      at('2026-10-05T15:00:00Z');
      assert.equal((await push.eveningJob()).sent, 0);

      // next morning: Juma's prize news, in English; once only
      at('2026-10-06T04:00:00Z');
      const morning = await push.morningJob();
      assert.equal(morning.players, 2);
      const jumaNews = outbox.find((m) => m.to.endsWith('/juma'));
      assert.equal(jumaNews.title, '🏆 You won 1,000 seeds!');
      assert.match(jumaNews.body, /1st on the daily board/);
      const neemaNews = outbox.find((m) => m.to.endsWith('/neema'));
      assert.equal(neemaNews.lang, 'sw');
      assert.match(neemaNews.title, /Umeshinda mbegu 600/);
      outbox.length = 0;
      assert.equal((await push.morningJob()).sent, 0, 'prize news goes out once');

      // that evening Neema runs; Juma does not: only Juma is reminded, with today's leader
      at('2026-10-06T09:00:00Z');
      await post({ token: T.neema, name: 'Neema', score: 15000, distance: 1500, duration: 200 });
      at('2026-10-06T15:00:00Z');
      await push.eveningJob();
      assert.deepEqual(outbox.map((m) => m.to), ['https://push.example/juma']);
      assert.match(outbox[0].body, /Neema leads with 15,000/);
      outbox.length = 0;
      await push.eveningJob();
      assert.equal(outbox.length, 0, 'at most one reminder a day');

      // the dead browser was dropped after its 410
      const db = createClient({ url: process.env.TURSO_DATABASE_URL });
      const left = (await db.execute('SELECT endpoint FROM push_subs ORDER BY endpoint')).rows.map((r) => r.endpoint);
      db.close();
      assert.deepEqual(left, ['https://push.example/juma', 'https://push.example/neema']);
    });
  } finally {
    push.setPushSender(null);
    if (prev.pub == null) delete process.env.VAPID_PUBLIC_KEY; else process.env.VAPID_PUBLIC_KEY = prev.pub;
    if (prev.priv == null) delete process.env.VAPID_PRIVATE_KEY; else process.env.VAPID_PRIVATE_KEY = prev.priv;
  }
});

test('reminders back off: daily for three days, then every third day, then never', async () => {
  const { remindToday } = await import('./push.js');
  const days = Array.from({ length: 40 }, (_, i) => i).filter(remindToday);
  assert.deepEqual(days, [1, 2, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30]);
});

test('Derby Day: a side sticks, runs pull the rope, nothing counts outside the event', async () => {
  await withDb(async () => {
    const at = (iso) => setLeaderboardClock(() => new Date(iso));
    const run = (token, name, distance, extra = {}) => post({ token, name, score: distance * 10, distance, duration: 300, ...extra });

    at('2026-10-08T12:00:00Z'); // before it opens: no side, no tally
    assert.equal((await run(T.juma, 'Juma', 900, { side: 'green' })).body.derby, null);

    at('2026-10-10T12:00:00Z');
    const juma = await run(T.juma, 'Juma', 1200, { side: 'green' });
    assert.deepEqual(juma.body.derby, { side: 'green', added: 1200 });
    // trying to switch sides keeps the first pick
    assert.deepEqual((await run(T.juma, 'Juma', 800, { side: 'red' })).body.derby, { side: 'green', added: 800 });
    await run(T.neema, 'Neema', 1500, { side: 'red' });
    const fake = await run(T.amani, 'Amani', 5000, { side: 'red', duration: 10 }); // impossible pace: turned away
    assert.equal(fake.status, 422);
    assert.equal(fake.body.code, 'IMPLAUSIBLE');
    assert.equal((await post({ action: 'side', token: T.kito, side: 'red' })).body.pending, true, 'no runner yet: joins with the first run');
    assert.equal((await post({ action: 'side', token: T.neema, side: 'green' })).body.side, 'red');

    const board = await handleScoreRequest('GET', undefined, { board: 'derby' });
    assert.equal(board.body.live, true);
    assert.deepEqual(board.body.sides.green, { distance: 2000, runs: 2, fans: 1, perFan: 2000 });
    assert.deepEqual(board.body.sides.red, { distance: 1500, runs: 1, fans: 1, perFan: 1500 });

    at('2026-10-13T09:00:00Z'); // it has closed: the score is frozen
    assert.equal((await run(T.neema, 'Neema', 9000)).body.derby, null);
    const final = await handleScoreRequest('GET', undefined, { board: 'derby' });
    assert.equal(final.body.live, false);
    assert.equal(final.body.sides.red.distance, 1500);
    assert.equal((await post({ action: 'side', token: T.hanki, side: 'red' })).body.code, 'CLOSED');
  });
});

test('admin dashboard: key required, stats add up, a ban clears the boards, broadcasts are spaced', async () => {
  const { handleAdminRequest } = await import('./admin.js');
  const push = await import('./push.js');
  const prev = { key: process.env.KIMBIA_ADMIN_KEY, pub: process.env.VAPID_PUBLIC_KEY, priv: process.env.VAPID_PRIVATE_KEY };
  process.env.KIMBIA_ADMIN_KEY = 'admin-test-key';
  process.env.VAPID_PUBLIC_KEY = 'test-public';
  process.env.VAPID_PRIVATE_KEY = 'test-private';
  const sent = [];
  push.setPushSender(async (sub, payload) => sent.push(payload));
  const admin = (body) => handleAdminRequest('POST', { adminKey: 'admin-test-key', ...body });
  try {
    await withDb(async () => {
      setLeaderboardClock(() => new Date('2026-10-10T09:00:00Z'));
      assert.equal((await handleAdminRequest('POST', { action: 'overview', adminKey: 'nope' })).status, 403);
      await post({ token: T.juma, name: 'Juma', score: 9000, distance: 900, duration: 120, side: 'green' });
      await post({ token: T.neema, name: 'Neema', score: 4000, distance: 400, duration: 120 });
      await post({ token: T.thief, name: 'Thief', score: 90000, distance: 2000, duration: 120, side: 'red' });
      await push.handlePushRequest('POST', { action: 'subscribe', token: T.juma, subscription: { endpoint: 'https://push.example/j', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) } } });

      const o = (await admin({ action: 'overview' })).body;
      assert.equal(o.players, 3);
      assert.equal(o.activeToday, 3);
      assert.equal(o.runsAll, 3); // runs carry the database's own clock, so check the total, not today's
      assert.equal(o.notify, 1);
      assert.equal(o.series.length, 14);
      assert.equal(o.series.at(-1).players, 3);
      assert.equal(o.derby.sides.red.distance, 2000);

      const found = (await admin({ action: 'players', q: 'thi' })).body.players;
      assert.deepEqual(found.map((p) => p.name), ['Thief']);
      const thief = found[0];
      assert.equal(thief.side, 'red');

      // ban: off the all-time and day boards; later runs don't pull the derby rope
      await admin({ action: 'ban', id: thief.id, banned: true, reason: 'impossible score' });
      const top = (await handleScoreRequest('GET', undefined, {})).body.top.map((r) => r.name);
      assert.ok(!top.includes('Thief'));
      const day = (await handleScoreRequest('GET', undefined, { board: 'day' })).body.top.map((r) => r.name);
      assert.deepEqual(day, ['Juma', 'Neema']);
      await post({ token: T.thief, name: 'Thief', score: 95000, distance: 2500, duration: 120 });
      assert.equal((await handleScoreRequest('GET', undefined, { board: 'derby' })).body.sides.red.distance, 2000);
      assert.equal((await admin({ action: 'player', id: thief.id })).body.player.banned, 'impossible score');
      await admin({ action: 'ban', id: thief.id, banned: false });
      assert.ok((await handleScoreRequest('GET', undefined, {})).body.top.map((r) => r.name).includes('Thief'));

      // broadcast reaches subscribers, then waits 10 minutes
      const b = await admin({ action: 'broadcast', title: 'Derby tonight!', body: 'Pick your side and run.' });
      assert.deepEqual(b.body, { devices: 1, sent: 1, inbox: true });
      assert.equal(sent[0].title, 'Derby tonight!');
      assert.equal((await admin({ action: 'broadcast', title: 'Again', body: 'Too soon' })).status, 429);
    });
  } finally {
    push.setPushSender(null);
    for (const [k, v] of [['KIMBIA_ADMIN_KEY', prev.key], ['VAPID_PUBLIC_KEY', prev.pub], ['VAPID_PRIVATE_KEY', prev.priv]]) {
      if (v == null) delete process.env[k]; else process.env[k] = v;
    }
  }
});

test('inbox: prizes, bet results and announcements reach the game, with or without notifications', async () => {
  const { handleChallengeRequest } = await import('./challenges.js');
  const { handleAdminRequest } = await import('./admin.js');
  const push = await import('./push.js');
  const prev = { key: process.env.KIMBIA_ADMIN_KEY, pub: process.env.VAPID_PUBLIC_KEY };
  process.env.KIMBIA_ADMIN_KEY = 'admin-test-key';
  delete process.env.VAPID_PUBLIC_KEY; // no notification keys: the inbox still fills
  const inbox = async (token) => (await push.handlePushRequest('POST', { action: 'inbox', token })).body.messages;
  try {
    await withDb(async () => {
      const at = (iso) => setLeaderboardClock(() => new Date(iso));
      at('2026-10-05T09:00:00Z');
      await post({ token: T.juma, name: 'Juma', score: 9000, distance: 900, duration: 120 });
      await post({ token: T.neema, name: 'Neema', score: 4000, distance: 400, duration: 120 });
      // a bet: Neema takes Juma's challenge and loses
      const made = await handleChallengeRequest('POST', { action: 'create', token: T.juma, name: 'Juma', runner: 'zuri', score: 9000, distance: 900, duration: 120, route: 'rabc', stake: 100 });
      await handleChallengeRequest('POST', { action: 'accept', token: T.neema, id: made.body.id, name: 'Neema' });
      await handleChallengeRequest('POST', { action: 'finish', token: T.neema, id: made.body.id, score: 5000 });

      at('2026-10-05T10:00:00Z');
      await handleAdminRequest('POST', { adminKey: 'admin-test-key', action: 'broadcast', title: 'Derby tonight!', body: 'Pick your side.' });

      // next day: Monday's prizes settle (twice, as if two servers raced) — one message each
      at('2026-10-06T09:00:00Z');
      await handleScoreRequest('GET', undefined, { board: 'day' });
      await handleScoreRequest('POST', { action: 'prizes', token: T.neema });

      const j = await inbox(T.juma);
      // the result replaces "Neema took your bet": one message for the challenge
      assert.deepEqual(j.map((m) => m.kind), ['prize', 'broadcast', 'bet-won']);
      assert.deepEqual(j[0].data, { kind: 'day', period: '2026-10-05', rank: 1, amount: 1000, score: 9000 });
      assert.equal(j[1].data.title, 'Derby tonight!');
      assert.equal(j[2].data.name, 'Neema');
      const n = await inbox(T.neema);
      assert.deepEqual(n.map((m) => m.kind), ['prize', 'broadcast'], "others' bets stay private");
      // someone who never saved a run still sees announcements
      assert.deepEqual((await inbox(T.kito)).map((m) => m.kind), ['broadcast']);
      // after 30 days a message drops out
      at('2026-11-10T09:00:00Z');
      assert.equal((await inbox(T.juma)).length, 0);
    });
  } finally {
    if (prev.key == null) delete process.env.KIMBIA_ADMIN_KEY; else process.env.KIMBIA_ADMIN_KEY = prev.key;
    if (prev.pub != null) process.env.VAPID_PUBLIC_KEY = prev.pub;
  }
});

test('name check: free, yours, taken with free suggestions; saving a taken name suggests too', async () => {
  await withDb(async () => {
    await post({ token: T.juma, name: 'Juma', score: 100, distance: 10, duration: 10 });
    const check = (token, name) => handleScoreRequest('POST', { action: 'check', token, name }).then((r) => r.body);
    assert.deepEqual(await check(T.neema, 'Neema'), { ok: true, name: 'Neema' });
    assert.deepEqual(await check(T.juma, 'juma'), { ok: true, name: 'juma', yours: true });
    const taken = await check(T.neema, ' JUMA ');
    assert.equal(taken.ok, false);
    assert.equal(taken.reason, 'taken');
    assert.ok(taken.suggestions.length >= 2 && taken.suggestions.every((n) => n.toLowerCase().startsWith('juma')));
    for (const n of taken.suggestions) assert.equal((await check(T.neema, n)).ok, true, `${n} is free`);
    assert.equal((await check(T.neema, '   ')).reason, 'invalid');
    assert.equal((await check(T.neema, 'x'.repeat(17))).reason, 'invalid');
    // trying to save it anyway: 409 with suggestions, and one of them saves fine
    const res = await post({ token: T.neema, name: 'Juma', score: 50, distance: 5, duration: 10 });
    assert.equal(res.status, 409);
    assert.equal(res.body.code, 'NAME_TAKEN');
    const ok = await post({ token: T.neema, name: res.body.suggestions[0], score: 50, distance: 5, duration: 10 });
    assert.equal(ok.status, 200);
    // a 16-character name with emoji counts by characters, like the game does
    const emoji = 'Gee🥀🥀🥀🥀🥀🥀🥀🥀🥀🥀🥀🥀🥀';
    assert.equal([...emoji].length, 16);
    assert.equal((await post({ token: T.amani, name: emoji, score: 1, distance: 1, duration: 1 })).status, 200);
  });
});

test('fair play: runs that could not have happened are turned away; real ones still save', async () => {
  // validation keeps the multiplier only when it is a real one
  assert.equal(validateSubmission({ token: T.juma, name: 'Juma', score: 10, mult: 31 }).ok, false);
  assert.equal(validateSubmission({ token: T.juma, name: 'Juma', score: 10, mult: 0 }).ok, false);
  assert.equal(validateSubmission({ token: T.juma, name: 'Juma', score: 10, mult: 7 }).value.mult, 7);
  assert.equal(validateSubmission({ token: T.juma, name: 'Juma', score: 10 }).value.mult, null);

  const { plausibleRun, scoreCeiling } = await import('./plausible.js');
  // the live board's real runs, as posted (top run: 1.63 M points over 35 km in about 18 minutes)
  for (const r of [
    { score: 1_630_889, distance: 34_973, seeds: 15_686, duration: 1080 },
    { score: 1_247_312, distance: 29_372, seeds: 12_000, duration: 896 },
    { score: 26_540, distance: 649, seeds: 207, duration: 40 },
    { score: 130, distance: 70, seeds: 2, duration: 5 },
  ]) assert.equal(plausibleRun(r).ok, true, JSON.stringify(r));
  assert.equal(plausibleRun({ score: 1000, distance: 5000, duration: 10 }).reason, 'pace');
  assert.equal(plausibleRun({ score: 99_999_999, distance: 1000, duration: 100 }).reason, 'score');
  assert.equal(plausibleRun({ score: 50_000, distance: 1000, duration: 100, mult: 1 }).reason, 'score', 'a ×1 runner cannot score 50 a metre');
  assert.equal(plausibleRun({ score: 50_000, distance: 1000, duration: 100, mult: 3 }).ok, true);
  assert.equal(plausibleRun({ score: 100, distance: 100, duration: 10, seeds: 90_000 }).reason, 'seeds');
  assert.ok(scoreCeiling(1000, 1) < scoreCeiling(1000, 2));

  await withDb(async () => {
    const real = await post({ token: T.juma, name: 'Juma', score: 9000, distance: 900, duration: 60, mult: 2 });
    assert.equal(real.status, 200);
    const fake = await post({ token: T.thief, name: 'Thief', score: 99_999_999, distance: 1000, duration: 100 });
    assert.equal(fake.status, 422);
    assert.equal(fake.body.code, 'IMPLAUSIBLE');
    const top = await handleScoreRequest('GET');
    assert.deepEqual(top.body.top.map((r) => r.name), ['Juma'], 'the fake run never reaches the board');
  });
});

test('fair play: a device can only post a few runs a minute; a busy network gets more room', async () => {
  const { RATE } = await import('./leaderboard.js');
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-09T09:00:00Z'));
    const ctx = { ip: '41.59.1.1' };
    const send = (token, score) => handleScoreRequest('POST', { token, name: token === T.juma ? 'Juma' : 'Neema', score, distance: 100, duration: 10 }, undefined, ctx);
    for (let i = 0; i < RATE.perDevice; i++) assert.equal((await send(T.juma, 100 + i)).status, 200);
    const blocked = await send(T.juma, 999);
    assert.equal(blocked.status, 429);
    assert.equal(blocked.body.code, 'RATE_LIMITED');
    // another phone on the same carrier address is not held back
    assert.equal((await send(T.neema, 50)).status, 200);
    // a minute later the device may post again
    setLeaderboardClock(() => new Date('2026-10-09T09:01:01Z'));
    assert.equal((await send(T.juma, 1000)).status, 200);
  });
});

test('fair play: prize boards skip impossible runs and count the multiplier up to ×10', async () => {
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-05T09:00:00Z'));
    // a ×30 veteran's 30,000 counts as 10,000 for prizes; a ×2 runner's 12,000 counts in full
    await post({ token: T.juma, name: 'Juma', score: 30_000, distance: 1000, duration: 60, mult: 30 });
    await post({ token: T.neema, name: 'Neema', score: 12_000, distance: 1000, duration: 60, mult: 2 });
    // saved before the multiplier was recorded: counts as it is
    await post({ token: T.amani, name: 'Amani', score: 11_000, distance: 1000, duration: 60 });
    const day = await handleScoreRequest('GET', undefined, { board: 'day' });
    assert.deepEqual(day.body.top.map((r) => [r.name, r.score]), [['Neema', 12_000], ['Amani', 11_000], ['Juma', 10_000]]);
    // the all-time board still shows the real score
    const all = await handleScoreRequest('GET');
    assert.equal(all.body.top[0].name, 'Juma');
    assert.equal(all.body.top[0].score, 30_000);
  });
});

test('fair play: friend bets turn away runs that could not have happened, and pay nothing for them', async () => {
  await withDb(async () => {
    // an impossible run cannot open a bet
    const bad = await chPost(host({ score: 99_999_999, distance: 1000, duration: 100 }));
    assert.equal(bad.status, 422);
    assert.equal(bad.body.code, 'IMPLAUSIBLE');
    assert.equal((await chPost(host({ score: 50_000, distance: 1000, duration: 100, mult: 1 }))).status, 422);
    assert.equal((await chPost(host({ score: 50_000, distance: 1000, duration: 100, mult: 3 }))).status, 200, 'a ×3 runner can');
    assert.equal((await chPost(host({ mult: 31 }))).status, 400);

    const { id } = (await chPost(host())).body;
    await chPost({ action: 'accept', token: T.neema, id, name: 'Neema' });
    // a rival's impossible answer does not settle the bet
    const fake = await chPost({ action: 'finish', token: T.neema, id, score: 99_999_999, distance: 1000, duration: 100 });
    assert.equal(fake.status, 422);
    assert.equal(fake.body.code, 'IMPLAUSIBLE');
    const tooFast = await chPost({ action: 'finish', token: T.neema, id, score: 6000, distance: 5000, duration: 10 });
    assert.equal(tooFast.status, 422);
    assert.equal((await chPost({ action: 'finish', token: T.neema, id, score: 6000, distance: 'far' })).status, 400);
    assert.equal((await chGet(id)).body.challenge.status, 'taken');
    assert.equal((await chPost({ action: 'collect', token: T.neema })).body.payouts.length, 0, 'no coins for a fake run');
    // a real run still settles it
    const fin = await chPost({ action: 'finish', token: T.neema, id, score: 7000, distance: 800, duration: 60, seeds: 60, mult: 2 });
    assert.deepEqual(fin.body, { winner: 'rival', pot: 200, hostName: 'Juma', hostScore: 5000 });
  });
});

test('fair play: the "Today #n" rank on the share card matches the day board', async () => {
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-05T09:00:00Z'));
    const neema = await post({ token: T.neema, name: 'Neema', score: 12_000, distance: 1000, duration: 60, mult: 2 });
    assert.equal(neema.body.daily.rank, 1);
    const amani = await post({ token: T.amani, name: 'Amani', score: 11_000, distance: 1000, duration: 60 });
    assert.equal(amani.body.daily.rank, 2);
    // a ×30 veteran's 30,000 counts as 10,000 for the day, so it is third, not first
    const juma = await post({ token: T.juma, name: 'Juma', score: 30_000, distance: 1000, duration: 60, mult: 30 });
    assert.equal(juma.body.daily.rank, 3);
    const day = await handleScoreRequest('GET', undefined, { board: 'day' });
    assert.deepEqual(day.body.top.map((r) => r.name), ['Neema', 'Amani', 'Juma']);
    const kito = await post({ token: T.kito, name: 'Kito', score: 10_500, distance: 1000, duration: 60, mult: 2 });
    assert.equal(kito.body.daily.rank, 3, 'Kito\'s 10,500 beats Juma\'s capped 10,000');
    const day2 = await handleScoreRequest('GET', undefined, { board: 'day' });
    assert.equal(day2.body.top.findIndex((r) => r.name === 'Kito') + 1, 3);
  });
});

test('boards page past the top 20, count every runner and find you wherever you are', async () => {
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-09T09:00:00Z'));
    const tokens = Array.from({ length: 120 }, (_, i) => tok(1000 + i));
    for (const [i, token] of tokens.entries()) {
      const res = await post({ token, name: `Runner${i}`, score: 1000 + i * 10, distance: 200, duration: 60 });
      assert.equal(res.status, 200);
    }
    const lowest = (await post({ token: tokens[0], name: 'Runner0', score: 1, distance: 1, duration: 1 })).body.entry.id;
    for (const board of ['all', 'day', 'week', 'month']) {
      const get = (q) => handleScoreRequest('GET', undefined, board === 'all' ? q : { board, ...q }).then((r) => r.body);
      // old clients still get the top 20
      assert.equal((await get({})).top.length, 20, board);
      const p1 = await get({ from: '0', me: String(lowest) });
      assert.equal(p1.total, 120, board);
      assert.equal(p1.top.length, 50);
      assert.equal(p1.more, true);
      assert.deepEqual([p1.top[0].rank, p1.top[0].name], [1, 'Runner119']);
      assert.deepEqual([p1.you.rank, p1.you.name], [120, 'Runner0'], `${board}: the last runner sees their own place`);
      const p3 = await get({ from: '100' });
      assert.equal(p3.top.length, 20);
      assert.equal(p3.more, false);
      assert.deepEqual([p3.top[0].rank, p3.top.at(-1).rank, p3.top.at(-1).name], [101, 120, 'Runner0']);
      assert.equal(p3.you, null);
      if (board !== 'all') assert.deepEqual([p1.top[0].prize > 0, p3.top[0].prize], [true, 0]);
      // nonsense paging falls back to the start
      assert.equal((await get({ from: '-5', me: 'x' })).from, 0);
    }
  });
});

test('invite links: a friend who joins and runs pays both sides once, up to the cap', async () => {
  const { REFERRAL } = await import('../app/data/content.js');
  const { refCode, refId, cleanHandle } = await import('./referrals.js');
  const { handleAdminRequest } = await import('./admin.js');
  assert.equal(refId(refCode(1234)), 1234);
  for (const bad of ['', 'ZZ ZZ', '../1', 'x'.repeat(11), '0', null]) assert.equal(refId(bad), null, String(bad));
  assert.equal(cleanHandle('@kimbia.game'), 'kimbia.game');
  assert.equal(cleanHandle('https://www.tiktok.com/@kimbia_tz?lang=en'), 'kimbia_tz');
  assert.equal(cleanHandle('not a handle!'), null);

  const prevKey = process.env.KIMBIA_ADMIN_KEY;
  process.env.KIMBIA_ADMIN_KEY = 'admin-test-key';
  try {
    await withDb(async () => {
      setLeaderboardClock(() => new Date('2026-10-10T09:00:00Z'));
      const claim = (token) => handleScoreRequest('POST', { action: 'referrals', token }).then((r) => r.body);
      const juma = (await post({ token: T.juma, name: 'Juma', score: 500, distance: 100, duration: 20 })).body.entry;
      const code = (await claim(T.juma)).code;
      assert.equal(code, refCode(juma.id));
      assert.deepEqual((await handleScoreRequest('GET', undefined, { ref: code })).body, { name: 'Juma', best: 500, welcome: REFERRAL.welcome });
      assert.equal((await handleScoreRequest('GET', undefined, { ref: 'zzzz' })).status, 404);

      // Neema joins with Juma's link; a short run does not count yet
      await post({ token: T.neema, name: 'Neema', score: 100, distance: 50, duration: 10, ref: code });
      let mine = await claim(T.juma);
      assert.deepEqual([mine.joined, mine.pending, mine.collected], [0, 1, 0]);
      assert.deepEqual(mine.friends, [{ name: 'Neema', done: false }]);
      // a real run makes it count: Juma collects once, Neema gets her welcome once
      await post({ token: T.neema, name: 'Neema', score: 6000, distance: REFERRAL.qualifyM + 10, duration: 60, ref: code });
      mine = await claim(T.juma);
      assert.deepEqual([mine.joined, mine.pending, mine.collected, mine.earned], [1, 0, REFERRAL.reward, REFERRAL.reward]);
      assert.equal((await claim(T.juma)).collected, 0, 'paid only once');
      assert.equal((await claim(T.neema)).welcome, REFERRAL.welcome);
      assert.equal((await claim(T.neema)).welcome, 0);
      // Juma hears about it in his inbox
      const inbox = (await (await import('./inbox.js')).inboxFor({ token: T.juma })).body.messages;
      assert.deepEqual([inbox[0].kind, inbox[0].data.name], ['ref-joined', 'Neema']);

      // only brand-new runners can be referred, and nobody refers themselves
      await post({ token: T.amani, name: 'Amani', score: 100, distance: 50, duration: 10 });
      await post({ token: T.amani, name: 'Amani', score: 6000, distance: 900, duration: 60, ref: code });
      const amani = await claim(T.amani);
      await post({ token: T.kito, name: 'Kito', score: 6000, distance: 900, duration: 60, ref: amani.code });
      assert.equal((await claim(T.amani)).joined, 1);
      assert.equal((await claim(T.juma)).joined, 1, 'Amani existed before the link');
      await post({ token: T.hanki, name: 'Hanki', score: 6000, distance: 900, duration: 60, ref: 'zz9' });
      assert.equal((await claim(T.hanki)).welcome, 0, 'an invite from nobody pays nothing');

      // past the cap, friends still count but no longer pay the inviter
      for (let i = 0; i < REFERRAL.cap + 2; i++) {
        await post({ token: tok(200 + i), name: `Pal${i}`, score: 6000, distance: 900, duration: 60, ref: code });
      }
      mine = await claim(T.juma);
      assert.equal(mine.joined, REFERRAL.cap + 3);
      assert.equal(mine.earned, REFERRAL.cap * REFERRAL.reward);
      assert.equal(mine.collected, (REFERRAL.cap - 1) * REFERRAL.reward);

      // the admin sets the TikTok handle; the game reads it
      const admin = (body) => handleAdminRequest('POST', { adminKey: 'admin-test-key', ...body }).then((r) => r);
      assert.equal((await admin({ action: 'social', tiktok: 'bad handle!' })).status, 400);
      assert.equal((await admin({ action: 'social', tiktok: '@kimbia.game' })).body.tiktok, 'kimbia.game');
      assert.deepEqual((await handleScoreRequest('GET', undefined, { board: 'social' })).body, { tiktok: 'kimbia.game' });
      assert.equal((await admin({ action: 'overview' })).body.invitesJoined, REFERRAL.cap + 4);
      assert.equal((await admin({ action: 'social', tiktok: '' })).body.tiktok, null);
      assert.deepEqual((await handleScoreRequest('GET', undefined, { board: 'social' })).body, { tiktok: null });
    });
  } finally {
    if (prevKey === undefined) delete process.env.KIMBIA_ADMIN_KEY;
    else process.env.KIMBIA_ADMIN_KEY = prevKey;
  }
});

test('challenge notifications clear once the friend has played, declined, or the bet ran out', async () => {
  const push = await import('./push.js');
  const prevPub = process.env.VAPID_PUBLIC_KEY;
  delete process.env.VAPID_PUBLIC_KEY;
  const inbox = async (token) => (await push.handlePushRequest('POST', { action: 'inbox', token })).body;
  const view = async (token, id) => (await chPost({ action: 'view', token, id })).body.challenge;
  try {
    await withDb(async () => {
      const t0 = Date.parse('2026-10-05T08:00:00Z');
      setLeaderboardClock(() => new Date(t0));
      await post({ token: T.juma, name: 'Juma', score: 5000, distance: 700, duration: 50 });
      await post({ token: T.neema, name: 'Neema', score: 100, distance: 70, duration: 10 });

      // a free challenge: waiting for Neema until she plays it, then gone on every device
      const free = (await chPost(host({ stake: 0 }))).body.id;
      assert.deepEqual([(await view(T.neema, free)).done, (await view(T.neema, free)).you], [false, null]);
      assert.equal((await view(T.juma, free)).you, 'host');
      assert.equal((await view(T.juma, free)).done, true, 'your own challenge never waits for you');
      assert.equal((await chPost({ action: 'done', token: T.neema, id: free })).status, 200);
      assert.equal((await view(T.neema, free)).done, true);
      assert.equal((await view(T.kito, free)).done, false, 'only for the one who played');
      // declining works the same, and twice is harmless
      await chPost({ action: 'done', token: T.kito, id: free, reason: 'declined' });
      await chPost({ action: 'done', token: T.kito, id: free, reason: 'declined' });
      assert.equal((await view(T.kito, free)).done, true);
      assert.equal((await chPost({ action: 'done', token: T.kito, id: 'zzzzzzzz' })).status, 404);
      assert.equal((await chPost({ action: 'view', token: 'bad', id: free })).status, 400);

      // a bet: "Neema took your bet" while it runs, then only the result
      const bet = (await chPost(host())).body.id;
      await chPost({ action: 'accept', token: T.neema, id: bet, name: 'Neema' });
      assert.deepEqual((await inbox(T.juma)).messages.map((m) => m.kind), ['bet-taken']);
      assert.equal((await view(T.neema, bet)).done, false, 'still to run');
      await chPost({ action: 'finish', token: T.neema, id: bet, score: 7000, distance: 800, duration: 60 });
      assert.equal((await view(T.neema, bet)).done, true);
      const after = await inbox(T.juma);
      assert.deepEqual(after.messages.map((m) => m.kind), ['bet-lost']);
      assert.equal(after.seen, 0);

      // read on one device: read everywhere, and it never goes backwards
      const read = await push.handlePushRequest('POST', { action: 'inbox-read', token: T.juma, at: after.messages[0].at });
      assert.equal(read.body.seen, after.messages[0].at);
      await push.handlePushRequest('POST', { action: 'inbox-read', token: T.juma, at: 5 });
      assert.equal((await inbox(T.juma)).seen, after.messages[0].at);
      assert.equal((await push.handlePushRequest('POST', { action: 'inbox-read', token: T.juma, at: 'x' })).status, 400);

      // a bet the friend never finished lapses: the host gets one result, "took your bet" goes
      const lapse = (await chPost(host({ stake: 50 }))).body.id;
      await chPost({ action: 'accept', token: T.neema, id: lapse, name: 'Neema' });
      assert.equal((await inbox(T.juma)).messages[0].kind, 'bet-taken');
      setLeaderboardClock(() => new Date(t0 + TAKEN_TTL + 1000));
      const lapsed = (await inbox(T.juma)).messages;
      assert.deepEqual(lapsed.map((m) => m.kind), ['bet-won', 'bet-lost']);
      assert.equal(lapsed[0].data.forfeit, true);
      assert.equal((await view(T.neema, lapse)).done, true);
      // and its coins are still paid once
      assert.deepEqual((await chPost({ action: 'collect', token: T.juma })).body.payouts.filter((p) => p.id === lapse).map((p) => p.kind), ['forfeit']);

      // an open bet that ran out is done for anyone who opens it
      const old = (await chPost(host({ stake: 50 }))).body.id;
      setLeaderboardClock(() => new Date(t0 + OPEN_TTL + TAKEN_TTL + 5000));
      assert.equal((await view(T.kito, old)).done, true);
    });
  } finally {
    if (prevPub != null) process.env.VAPID_PUBLIC_KEY = prevPub;
  }
});

test('stale "took your bet" messages from before results replaced them are tidied on fetch', async () => {
  const push = await import('./push.js');
  const { postInbox } = await import('./inbox.js');
  const { getClient, playerIdForToken } = await import('./leaderboard.js');
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-05T08:00:00Z'));
    await post({ token: T.juma, name: 'Juma', score: 5000, distance: 700, duration: 50 });
    const bet = (await chPost(host())).body.id;
    await chPost({ action: 'accept', token: T.neema, id: bet, name: 'Neema' });
    await chPost({ action: 'finish', token: T.neema, id: bet, score: 100, distance: 70, duration: 10 });
    // as an older server left it: the taken message is still there next to the result
    const db = await getClient();
    const jumaId = await playerIdForToken(db, hashToken(T.juma));
    await postInbox(db, jumaId, 'bet-taken', { name: 'Neema', stake: 100 }, `bet-taken:${bet}`);
    const kinds = (await push.handlePushRequest('POST', { action: 'inbox', token: T.juma })).body.messages.map((m) => m.kind);
    assert.deepEqual(kinds, ['bet-won']);
  });
});

test('prize boards show the real run next to what it counts for', async () => {
  await withDb(async () => {
    setLeaderboardClock(() => new Date('2026-10-12T09:00:00Z'));
    await post({ token: T.juma, name: 'Juma', score: 26_000, distance: 1000, duration: 60, mult: 13 });
    await post({ token: T.neema, name: 'Neema', score: 12_000, distance: 1000, duration: 60, mult: 2 });
    for (const board of ['day', 'week', 'month']) {
      for (const q of [{ board }, { board, from: '0', me: '1' }]) {
        const { top, you } = (await handleScoreRequest('GET', undefined, q)).body;
        const juma = top.find((r) => r.name === 'Juma');
        assert.deepEqual([juma.run, juma.score, juma.mult], [26_000, 20_000, 13], `${board} ${JSON.stringify(q)}`);
        const neema = top.find((r) => r.name === 'Neema');
        assert.deepEqual([neema.run, neema.score], [12_000, 12_000]);
        if (q.me) assert.equal(you.run, 26_000);
      }
    }
  });
});

test('shop: Snippe payment links pay hearts and seeds once, only after Snippe confirms', async () => {
  const pay = await import('./payments.js');
  const { createHmac } = await import('node:crypto');
  const prev = { key: process.env.SNIPPE_API_KEY, secret: process.env.SNIPPE_WEBHOOK_SECRET };
  process.env.SNIPPE_API_KEY = 'snp_test_key';
  process.env.SNIPPE_WEBHOOK_SECRET = 'whsec_test';
  // a fake Snippe: sessions it created, and their status
  const sessions = new Map();
  const calls = [];
  pay.setSnippeFetch(async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.authorization, body: init.body && JSON.parse(init.body) });
    const json = (status, data) => ({ ok: status < 300, status, json: async () => ({ code: status, data }) });
    if (init.method === 'POST' && url.endsWith('/api/v1/sessions')) {
      const body = JSON.parse(init.body);
      const ref = `sess_${sessions.size + 1}`;
      sessions.set(ref, { reference: ref, status: 'pending', amount: body.amount, currency: 'TZS', checkout_url: `https://snippe.me/checkout/${ref}`, metadata: body.metadata });
      return json(201, sessions.get(ref));
    }
    const m = url.match(/\/api\/v1\/sessions\/([^/?]+)$/);
    if (init.method === 'GET' && m && sessions.has(m[1])) return json(200, sessions.get(m[1]));
    return json(404, { message: 'not found' });
  });
  const shop = (body, ctx = {}) => pay.handlePayRequest('POST', body, {}, { origin: 'https://kimbia.test', ...ctx });
  const hook = (payload, { secret = 'whsec_test', ts = Math.floor(Date.parse('2026-10-13T09:00:00Z') / 1000) } = {}) => {
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex');
    return pay.handlePayRequest('POST', payload, {}, { raw, headers: { 'x-webhook-event': payload.type, 'x-webhook-signature': sig, 'x-webhook-timestamp': String(ts) } });
  };
  try {
    await withDb(async () => {
      setLeaderboardClock(() => new Date('2026-10-13T09:00:00Z'));
      assert.equal((await pay.handlePayRequest('GET')).body.ready, true);
      // a runner needs a name before buying
      assert.equal((await shop({ action: 'buy', token: T.juma, pack: 'h7' })).body.code, 'NAME_FIRST');
      await post({ token: T.juma, name: 'Juma', score: 100, distance: 50, duration: 10 });
      assert.equal((await shop({ action: 'buy', token: T.juma, pack: 'nope' })).status, 400);

      // buying 7 hearts opens a checkout for TSh 3,000 that comes back to the game
      const h = (await shop({ action: 'buy', token: T.juma, pack: 'h7' })).body;
      assert.match(h.url, /^https:\/\/snippe\.me\/checkout\//);
      const sent = calls.find((c) => c.method === 'POST');
      assert.equal(sent.auth, 'Bearer snp_test_key');
      assert.deepEqual([sent.body.amount, sent.body.currency, sent.body.redirect_url, sent.body.webhook_url], [3000, 'TZS', `https://kimbia.test/?paid=${h.order}`, 'https://kimbia.test/api/pay']);
      assert.equal((await shop({ action: 'order', token: T.juma, order: h.order })).body.status, 'pending');

      // a forged webhook pays nothing: bad signature, and even a well-signed one is checked with Snippe
      assert.equal((await hook({ type: 'payment.completed', data: { session_reference: 'sess_1' } }, { secret: 'wrong' })).status, 401);
      assert.equal((await hook({ type: 'payment.completed', data: { session_reference: 'sess_1' } }, { ts: 1 })).status, 401, 'stale');
      assert.equal((await hook({ type: 'payment.completed', data: { session_reference: 'sess_1', status: 'completed' } })).body.status, 'pending');
      assert.equal((await shop({ action: 'wallet', token: T.juma })).body.hearts, 0);

      // Snippe says it is paid: the webhook settles it, once
      sessions.get('sess_1').status = 'completed';
      assert.equal((await hook({ type: 'payment.completed', data: { session_reference: 'sess_1' } })).body.status, 'paid');
      await hook({ type: 'payment.completed', data: { session_reference: 'sess_1' } });
      const o = (await shop({ action: 'order', token: T.juma, order: h.order })).body;
      assert.deepEqual([o.status, o.hearts], ['paid', 7]);

      // a seed pack, settled by the game asking (no webhook); the seeds come out once
      const s = (await shop({ action: 'buy', token: T.juma, pack: 's12' })).body;
      sessions.get('sess_2').status = 'completed';
      const so = (await shop({ action: 'order', token: T.juma, order: s.order })).body;
      assert.deepEqual([so.status, so.seeds], ['paid', 12000]);
      assert.equal((await shop({ action: 'wallet', token: T.juma })).body.seeds, 0, 'collected only once');

      // a checkout paid for the wrong amount is held, not paid
      const w = (await shop({ action: 'buy', token: T.juma, pack: 'h3' })).body;
      Object.assign(sessions.get('sess_3'), { status: 'completed', amount: 500 });
      assert.equal((await shop({ action: 'order', token: T.juma, order: w.order })).body.status, 'pending');
      // an expired one closes
      setLeaderboardClock(() => new Date('2026-10-13T09:01:00Z'));
      Object.assign(sessions.get('sess_3'), { status: 'expired', amount: 1500 });
      assert.equal((await shop({ action: 'order', token: T.juma, order: w.order })).body.status, 'expired');

      // hearts are spent one revive at a time, never below zero; nobody else can see an order
      for (let i = 6; i >= 0; i--) assert.equal((await shop({ action: 'use', token: T.juma })).body.hearts, i);
      assert.equal((await shop({ action: 'use', token: T.juma })).body.code, 'NO_HEARTS');
      assert.equal((await shop({ action: 'order', token: T.neema, order: h.order })).status, 404);

      // the admin sees the takings
      const { salesSummary } = pay;
      const db = (await import('./leaderboard.js')).getClient;
      const sum = await salesSummary(await db(), Date.parse('2026-10-12T21:00:00Z'));
      assert.deepEqual([sum.paid, sum.revenue, sum.today], [2, 6000, 6000]);
    });
  } finally {
    pay.setSnippeFetch(null);
    for (const [k, v] of [['SNIPPE_API_KEY', prev.key], ['SNIPPE_WEBHOOK_SECRET', prev.secret]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('shop with payment links: no API key, the signed webhook carries the order back in ?meta=', async () => {
  const pay = await import('./payments.js');
  const { handleAdminRequest } = await import('./admin.js');
  const { createHmac } = await import('node:crypto');
  const prev = { key: process.env.SNIPPE_API_KEY, secret: process.env.SNIPPE_WEBHOOK_SECRET, admin: process.env.KIMBIA_ADMIN_KEY };
  delete process.env.SNIPPE_API_KEY;
  process.env.KIMBIA_ADMIN_KEY = 'admin-test-key';
  pay.setSnippeFetch(async () => { throw new Error('no API calls in link mode'); });
  const shop = (body) => pay.handlePayRequest('POST', body, {}, { origin: 'https://kimbia.test' });
  const admin = (body) => handleAdminRequest('POST', { adminKey: 'admin-test-key', ...body });
  const ts = Math.floor(Date.parse('2026-10-13T09:00:00Z') / 1000);
  const hook = (payload, secret = 'whsec_test') => {
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', secret).update(`${ts}.${raw}`).digest('hex');
    return pay.handlePayRequest('POST', payload, {}, { raw, headers: { 'x-webhook-event': payload.type, 'x-webhook-signature': sig, 'x-webhook-timestamp': String(ts) } });
  };
  const paid = (order, value, ref) => ({ type: 'payment.completed', id: `evt_${ref}`, data: { reference: ref, status: 'completed', amount: { value, currency: 'TZS' }, customer: { phone: '+255712345678' }, metadata: { url_metadata: { order, pack: 'h7' } } } });
  try {
    await withDb(async () => {
      setLeaderboardClock(() => new Date('2026-10-13T09:00:00Z'));
      await post({ token: T.juma, name: 'Juma', score: 100, distance: 50, duration: 10 });
      // links but no signing key: closed, and webhooks are refused
      delete process.env.SNIPPE_WEBHOOK_SECRET;
      assert.equal((await admin({ action: 'shop-links', links: { h7: 'https://evil.example/p/x' } })).status, 400);
      assert.equal((await admin({ action: 'shop-links', links: { h7: 'https://snippe.me/p/kimbia-7-hearts', s12: 'https://snippe.me/p/kimbia-12k' } })).status, 200);
      assert.equal((await pay.handlePayRequest('GET')).body.ready, false);
      assert.equal((await hook(paid('x', 3000, 'pi_0'))).status, 503);

      process.env.SNIPPE_WEBHOOK_SECRET = 'whsec_test';
      const open = (await pay.handlePayRequest('GET')).body;
      assert.deepEqual([open.ready, open.packs.map((p) => p.id)], [true, ['h7', 's12']]);
      assert.equal((await shop({ action: 'buy', token: T.juma, pack: 'h3' })).status, 400, 'no link, not on sale');

      // buying hands back the pack's link with the order in ?meta= (base64 JSON)
      const b = (await shop({ action: 'buy', token: T.juma, pack: 'h7' })).body;
      const url = new URL(b.url);
      assert.equal(url.origin + url.pathname, 'https://snippe.me/p/kimbia-7-hearts');
      assert.deepEqual(JSON.parse(Buffer.from(url.searchParams.get('meta'), 'base64').toString()), { order: b.order, pack: 'h7' });

      // forged or short payments pay nothing; the real one pays once, even if Snippe retries
      assert.equal((await hook(paid(b.order, 3000, 'pi_1'), 'wrong')).status, 401);
      assert.equal((await hook(paid(b.order, 500, 'pi_2'))).body.status, 'pending', 'wrong amount is held');
      assert.equal((await hook(paid(b.order, 3000, 'pi_3'))).body.status, 'paid');
      await hook(paid(b.order, 3000, 'pi_3'));
      const o = (await shop({ action: 'order', token: T.juma, order: b.order })).body;
      assert.deepEqual([o.status, o.hearts], ['paid', 7]);

      // a payment on a link opened outside the game shows on the admin page
      await hook({ type: 'payment.completed', data: { reference: 'pi_9', status: 'completed', amount: { value: 3000, currency: 'TZS' }, metadata: {} } });
      const sales = (await admin({ action: 'sales' })).body;
      assert.deepEqual(sales.unmatched.map((u) => u.reference).sort(), ['pi_2', 'pi_9']);
      assert.deepEqual([sales.secret, sales.apiKey, sales.summary.paid], [true, false, 1]);
    });
  } finally {
    pay.setSnippeFetch(null);
    for (const [k, v] of [['SNIPPE_API_KEY', prev.key], ['SNIPPE_WEBHOOK_SECRET', prev.secret], ['KIMBIA_ADMIN_KEY', prev.admin]]) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }
});

test('Savanna Cup sums three best Dar days and crowns the previous quarter', async () => {
  await withDb(async () => {
    const at = iso => setLeaderboardClock(() => new Date(iso));
    const cup = async me => (await handleScoreRequest('GET', undefined, { board: 'season', from: 0, me })).body;
    const run = (token, name, score, extra = {}) => post({ token, name, score, distance: 1000, duration: 60, runner: 'zuri', ...extra });
    at('2026-10-01T08:00:00Z');
    await run(T.juma, 'Juma', 1000);
    await run(T.juma, 'Juma', 2000);
    await run(T.neema, 'Neema', 10000, { mult: 20 });
    await run(T.thief, 'Thief', 90000, { distance: 500000 });
    for (const [day, score] of [[2, 3000], [3, 4000], [4, 1000]]) {
      at(`2026-10-0${day}T08:00:00Z`);
      await run(T.juma, 'Juma', score);
    }
    const live = await cup();
    assert.equal(live.period, '2026 Q4');
    assert.equal(live.endsAt, Date.parse('2026-12-31T21:00:00Z'));
    assert.deepEqual(live.top.map(r => [r.name, r.score, r.days]), [['Juma', 9000, 3], ['Neema', 5000, 1]]);
    assert.equal((await cup(live.top[1].id)).you.rank, 2);
    at('2026-12-31T21:00:00Z');
    const next = await cup();
    assert.equal(next.period, '2027 Q1');
    assert.equal(next.total, 0);
    assert.equal(next.champion.name, 'Juma');
    assert.equal(next.champion.score, 9000);
  });
});

const social = (token, op, args = {}) => post({ action: 'community', token, op, ...args });
const weekendRun = score => post({ token: T.juma, name: 'Juma', score, distance: 900, duration: 60, mult: 2 });

test('Community counts one weekend best per runner across team changes, using Dar time', async () => {
  await withDb(async () => {
    let ms = Date.parse('2026-12-11T20:59:59Z');
    setLeaderboardClock(() => new Date(ms));
    await weekendRun(4000);
    await post({ token: T.neema, name: 'Neema', score: 100, distance: 60 });
    const call = (op, args) => social(T.juma, op, args);
    assert.equal((await social(T.thief, 'home')).status, 403);
    const { body } = await call('createClub', { name: 'Simba' });
    assert.equal(body.period.active, false);
    const joined = await social(T.neema, 'joinClub', { code: body.me.club });
    assert.equal(joined.body.members.length, 2);
    await call('profile', { emblem: '🦁', region: 'Arusha' });
    ms += 1000;
    await weekendRun(9000);
    await call('profile', { emblem: '🦁', region: 'Shinyanga' });
    await weekendRun(8000);
    const home = (await call('home')).body;
    assert.equal(home.period.saturday, '2026-12-12');
    assert.equal(home.regions[0].name, 'Arusha');
    assert.equal(home.clubs[0].score, 9000);
    await weekendRun(9500);
    await call('leaveClub');
    ms += 48 * 3600000;
    await weekendRun(9900);
    const recap = (await call('home')).body;
    assert.equal(recap.period.active, false);
    assert.equal(recap.regions.length, 1);
    assert.equal(recap.regions[0].name, 'Shinyanga');
    assert.equal(recap.clubs[0].score, 9500);
    assert.equal(recap.me.club, null);
  });
});

test('Friends consent, private invitations, live distance, spectators, crashes and timeouts', async () => {
  await withDb(async () => {
    let ms = Date.now();
    setLeaderboardClock(() => new Date(ms));
    for (const name of ['Juma', 'Neema', 'Amani']) {
      await post({ token: T[name.toLowerCase()], name, score: 100, distance: 60 });
    }
    const a = (op, args) => social(T.juma, op, args);
    const b = (op, args) => social(T.neema, op, args);
    const { me, friends } = (await a('request', { name: 'Neema' })).body;
    const id = friends[0].id;
    assert.equal((await a('accept', { id })).body.friends[0].accepted, 0);
    assert.equal((await b('accept', { id: me.id })).body.friends[0].accepted, 1);
    const launch = async () => {
      const { code } = (await a('host', { invite: id })).body;
      assert.equal((await b('home')).body.invites[0].code, code);
      assert.equal((await social(T.amani, 'join', { code })).status, 409);
      assert.equal((await b('join', { code })).body.slot, 'b');
      assert.equal((await b('start', { code })).status, 403);
      assert.equal((await a('start', { code })).body.start, ms + 6000);
      assert.equal((await a('tick', { code, distance: 0 })).status, 400);
      ms += 26000;
      return code;
    };
    let code = await launch();
    const watch = async () => (await social(null, 'watch', { code })).body;
    assert.equal((await social(T.amani, 'tick', { code, distance: 50 })).status, 403);
    await b('tick', { code, distance: 200 });
    await b('tick', { code, distance: 50 });
    assert.equal((await watch()).b.distance, 200);
    assert.equal((await watch()).slot, null);
    await a('tick', { code, distance: 500 });
    assert.equal((await b('tick', { code, distance: 500 })).body.winner, 'a');
    assert.equal((await b('home')).body.friends[0].losses, 1);
    code = await launch();
    await a('tick', { code, distance: 150, out: true });
    await b('tick', { code, distance: 160, out: true });
    assert.equal((await watch()).winner, 'b');
    code = await launch();
    await a('tick', { code, distance: 20 });
    ms += 71000;
    assert.equal((await watch()).winner, 'a');
    assert.equal((await a('remove', { id })).body.friends.length, 0);
  });
});
