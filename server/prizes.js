/**
 * Day, week and month prize boards.
 *
 * A period's board is every player's single best run in it, read straight from daily_scores
 * (one row per player per Dar day). When a period closes, the first request that comes along
 * writes its top ten into `prizes`; each winner collects on their next visit, on whichever
 * device holds a key to their runner. Settling is idempotent: the unique keys on `prizes`
 * make a second, racing settle a no-op.
 */
import { PRIZES } from '../app/data/content.js';
import { darDay, periodDays, periodEnd, periodOf, previousPeriod } from '../app/data/daily.js';
import { TOKEN_RE, TOP_LIMIT, boardPage, getClient, hashToken, now, playerIdForToken } from './leaderboard.js';
import { postInbox } from './inbox.js';
import { fairRunSql, prizeScoreSql } from './plausible.js';

export const KINDS = ['day', 'week', 'month'];
// closed periods looked back over on each settle, so a quiet night still pays out
const LOOKBACK = { day: 7, week: 3, month: 2 };
// A run counts for prizes only when it passes the same checks as the score route
// (server/plausible.js), and its multiplier counts up to PRIZE_MULT_CAP.

/**
 * Best run per player across the period's days (one row each, with pid, id, name, score…).
 * One pass over the period's rows (a window ranks each player's runs), so a month of boards
 * costs about as much as a day.
 */
function periodInner(kind, period) {
  const [from, to] = periodDays(kind, period);
  return {
    sql: `SELECT player_id AS pid, id, name, pscore AS score, raw_score AS raw, run_mult AS mult, distance, seeds, allies, chapter, runner FROM (
            SELECT d.*, d.score AS raw_score, m.mult AS run_mult, ${prizeScoreSql('d', 'm')} AS pscore,
                   ROW_NUMBER() OVER (PARTITION BY d.player_id ORDER BY ${prizeScoreSql('d', 'm')} DESC, d.id ASC) AS pick
            FROM daily_scores d
            LEFT JOIN run_meta m ON m.day = d.day AND m.player_id = d.player_id
            WHERE d.day BETWEEN ? AND ? AND ${fairRunSql('d')} AND d.player_id NOT IN (SELECT player_id FROM banned)
          )
          WHERE pick = 1`,
    args: [from, to],
  };
}

const mapPeriod = (kind) => (row, rank) => ({
  id: Number(row.pid),
  rank,
  name: String(row.name),
  score: Number(row.score), // what counts for prizes: the multiplier up to PRIZE_MULT_CAP
  run: Number(row.raw ?? row.score), // the run as the player saw it
  mult: row.mult == null ? null : Number(row.mult),
  distance: Number(row.distance),
  seeds: Number(row.seeds),
  allies: Number(row.allies),
  chapter: Number(row.chapter),
  runner: String(row.runner),
  prize: PRIZES[kind][rank - 1] ?? 0,
});

/** The period's leaders, best first; ties go to whoever got there first. */
async function periodTop(db, kind, period, limit = TOP_LIMIT) {
  const { sql, args } = periodInner(kind, period);
  const result = await db.execute({ sql: `${sql} ORDER BY score DESC, id ASC LIMIT ?`, args: [...args, limit] });
  return result.rows.map((row, i) => mapPeriod(kind)(row, i + 1));
}

// Periods this server instance already knows are paid, per database client, so the common
// case (everything settled) costs no queries at all.
const settledBy = new WeakMap();

/** Writes the prize lists of every recently closed period that has not been paid yet. */
export async function settlePrizes(db) {
  const t = now().getTime();
  const today = darDay(now());
  const known = settledBy.get(db) ?? new Set();
  settledBy.set(db, known);
  const due = [];
  for (const kind of KINDS) {
    let period = periodOf(kind, today);
    for (let i = 0; i < LOOKBACK[kind]; i++) {
      period = previousPeriod(kind, period);
      const mark = `prizes:${kind}:${period}`;
      if (periodEnd(kind, period) <= t && !known.has(mark)) due.push({ kind, period, mark });
    }
  }
  if (!due.length) return;
  const marks = due.map((d) => d.mark);
  const done = new Set((await db.execute({
    sql: `SELECT key FROM meta WHERE key IN (${marks.map(() => '?').join(', ')})`,
    args: marks,
  })).rows.map((r) => String(r.key)));
  for (const { kind, period, mark } of due) {
    if (!done.has(mark)) {
      const winners = await periodTop(db, kind, period, PRIZES[kind].length);
      if (winners.length) {
        await db.batch(winners.map((w) => ({
          sql: `INSERT OR IGNORE INTO prizes (kind, period, rank, player_id, name, runner, score, amount, created_ms)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [kind, period, w.rank, w.id, w.name, w.runner, w.score, w.prize, t],
        })), 'write');
        for (const w of winners) {
          await postInbox(db, w.id, 'prize', { kind, period, rank: w.rank, amount: w.prize, score: w.score }, `prize:${kind}:${period}:${w.rank}`);
        }
      }
      await db.execute({ sql: 'INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)', args: [mark, String(t)] });
    }
    known.add(mark);
  }
}

/** Last period's winner, shown wearing the crown on this period's board. */
async function champion(db, kind, period) {
  const row = (await db.execute({
    sql: 'SELECT name, runner, score FROM prizes WHERE kind = ? AND period = ? AND rank = 1',
    args: [kind, previousPeriod(kind, period)],
  })).rows[0];
  return row ? { name: String(row.name), runner: String(row.runner), score: Number(row.score) } : null;
}

/** The live board for this day, week or month, with what each place wins and when it closes. */
export async function prizeBoard(kind, paged = null) {
  const db = await getClient();
  await settlePrizes(db);
  const period = periodOf(kind, darDay(now()));
  const { sql, args } = periodInner(kind, period);
  return {
    kind,
    period,
    endsAt: periodEnd(kind, period),
    prizes: PRIZES[kind],
    ...(paged ? await boardPage(db, sql, args, paged, mapPeriod(kind)) : { top: await periodTop(db, kind, period) }),
    champion: await champion(db, kind, period),
  };
}

/** Hands this player every prize they have won and not collected yet (each only once). */
export async function claimPrizes(body) {
  if (typeof body?.token !== 'string' || !TOKEN_RE.test(body.token)) {
    return { status: 400, body: { error: 'Player token is missing or invalid.' } };
  }
  const db = await getClient();
  await settlePrizes(db);
  const id = await playerIdForToken(db, hashToken(body.token));
  if (id == null) return { status: 200, body: { prizes: [] } };
  const result = await db.execute({
    sql: `UPDATE prizes SET claimed_ms = ? WHERE player_id = ? AND claimed_ms IS NULL
          RETURNING kind, period, rank, score, amount`,
    args: [now().getTime(), id],
  });
  const order = { month: 0, week: 1, day: 2 };
  const prizes = result.rows
    .map((r) => ({ kind: String(r.kind), period: String(r.period), rank: Number(r.rank), score: Number(r.score), amount: Number(r.amount) }))
    .sort((a, b) => order[a.kind] - order[b.kind] || a.rank - b.rank);
  return { status: 200, body: { prizes } };
}

/** Quarterly cup. Rank the sum of the best three distinct Dar days. The
 * existing daily rows provide one entry per player per day. No wallet payout. */
export async function seasonBoard(paged) {
  const db = await getClient();
  const day = darDay(now());
  const year = Number(day.slice(0, 4));
  const quarter = Math.floor((Number(day.slice(5, 7)) - 1) / 3);
  const boundary = q => new Date(Date.UTC(year, q * 3, 1)).toISOString().slice(0, 10);
  const sql = `WITH runs AS (
    SELECT d.*, ${prizeScoreSql('d', 'm')} AS points,
      ROW_NUMBER() OVER (PARTITION BY d.player_id ORDER BY ${prizeScoreSql('d', 'm')} DESC, d.id ASC) AS pick
    FROM daily_scores d LEFT JOIN run_meta m ON m.player_id = d.player_id AND m.day = d.day
    WHERE d.day >= ? AND d.day < ? AND ${fairRunSql('d')}
      AND d.player_id NOT IN (SELECT player_id FROM banned)
  )
  SELECT player_id AS pid, MAX(id) AS id, SUM(points) AS score, COUNT(*) AS days,
    MAX(CASE WHEN pick = 1 THEN name END) AS name, MAX(CASE WHEN pick = 1 THEN runner END) AS runner,
    SUM(distance) AS distance, SUM(seeds) AS seeds, SUM(allies) AS allies
  FROM runs WHERE pick <= 3 GROUP BY player_id`;
  const map = (r, rank) => ({
    id: Number(r.pid), name: String(r.name), runner: String(r.runner), rank,
    score: Number(r.score), days: Number(r.days), distance: Number(r.distance),
    seeds: Number(r.seeds), allies: Number(r.allies),
  });
  const start = boundary(quarter), end = boundary(quarter + 1);
  const page = await boardPage(db, sql, [start, end], paged ?? { from: 0, me: null }, map);
  const last = page.from ? null : (await db.execute({
    sql: `${sql} ORDER BY score DESC, id ASC LIMIT 1`, args: [boundary(quarter - 1), start],
  })).rows[0];
  return { ...page, kind: 'season', period: `${year} Q${quarter + 1}`, endsAt: Date.parse(end + 'T00:00:00+03:00'), champion: last ? map(last, 1) : null };
}
