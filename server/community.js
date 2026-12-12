import { randomBytes } from 'node:crypto';
import { darDay } from '../app/data/daily.js';
import { EMBLEMS, TEAMS, RACE_M, RACE_MS, weekend } from '../app/data/community.js';
import { TOKEN_RE, getClient, hashToken, nameKey, now, playerIdForToken } from './leaderboard.js';
import { prizeScore } from './plausible.js';

const ok = (body) => ({ status: 200, body });
const error = (message, status = 400) => ({ status, body: { error: message } });
const code = () => randomBytes(4).toString('hex').toUpperCase();
const rows = async (db, sql, ...args) => (await db.execute({ sql, args })).rows;
const one = async (...args) => (await rows(...args))[0];
const valid = 'NOT IN (SELECT player_id FROM banned)';
const LOBBY = 10 * 60000;

// The best posted weekend score follows its team at the time it was posted.
// One player can never count for two regions or clubs in the same weekend.
export async function weekendScore(db, pid, v, day) {
  const period = weekend(day);
  if (!period.active || !v.duration) return;
  await db.execute({
    sql: `INSERT INTO weekend_runs(saturday,pid,region,club,score)
      SELECT ?,pid,region,club,? FROM runner_profiles WHERE pid=? AND (region IS NOT NULL OR club IS NOT NULL)
      ON CONFLICT(saturday,pid) DO UPDATE SET region=excluded.region,club=excluded.club,score=excluded.score
      WHERE excluded.score > weekend_runs.score`,
    args: [period.saturday, prizeScore(v.score, v.mult), pid],
  });
}

async function home(db, pid, ms) {
  const period = weekend(darDay(new Date(ms)));
  const me = await one(
    db,
    `SELECT p.name, s.emblem,s.region,s.club,c.name AS clubName FROM players p
    LEFT JOIN runner_profiles s ON s.pid=p.id LEFT JOIN running_clubs c ON c.code=s.club WHERE p.id=?`,
    pid,
  );
  const friends = await rows(
    db,
    `SELECT p.id,p.name,p.best_score AS best,s.emblem,f.sender,f.accepted,
    (SELECT count(*) FROM live_rooms WHERE winner=? AND (host=p.id OR guest=p.id)) AS wins,
    (SELECT count(*) FROM live_rooms WHERE winner=p.id AND (host=? OR guest=?)) AS losses
    FROM friendships f JOIN players p ON p.id=CASE WHEN lo=? THEN hi ELSE lo END
    LEFT JOIN runner_profiles s ON s.pid=p.id WHERE (lo=? OR hi=?) AND p.id ${valid}
    ORDER BY accepted,p.best_score DESC`,
    pid,
    pid,
    pid,
    pid,
    pid,
    pid,
  );
  const invites = await rows(
    db,
    `SELECT r.code,p.name FROM live_rooms r JOIN players p ON p.id=r.host
    WHERE invite=? AND guest IS NULL AND closed=0 AND created>? ORDER BY created DESC LIMIT 8`,
    pid,
    ms - LOBBY,
  );
  const members = me.club
    ? await rows(
        db,
        `SELECT p.name,s.emblem FROM runner_profiles s JOIN players p ON p.id=s.pid
    WHERE club=? AND p.id ${valid} ORDER BY p.name LIMIT 100`,
        me.club,
      )
    : [];
  const standings = async (key) =>
    rows(
      db,
      `SELECT ${key === 'club' ? 'c.name' : 'w.region'} AS name,
    count(*) AS runners,sum(w.score) AS score FROM weekend_runs w LEFT JOIN running_clubs c ON c.code=w.club
    WHERE w.saturday=? AND w.${key} IS NOT NULL AND w.pid ${valid}
    GROUP BY w.${key} ORDER BY score DESC,name LIMIT 50`,
      period.saturday,
    );
  return ok({
    me: { ...me, id: pid },
    friends,
    invites,
    members,
    period,
    regions: await standings('region'),
    clubs: await standings('club'),
  });
}

async function room(db, pid, body, ms) {
  const op = body.op;
  let key = String(body.code ?? '')
    .trim()
    .toUpperCase();
  if (op === 'host') {
    const invite = body.invite ?? null;
    if (invite != null && !Number.isSafeInteger(invite)) return error('Choose a friend');
    if (
      invite != null &&
      !(await one(
        db,
        'SELECT 1 FROM friendships WHERE lo=min(?,?) AND hi=max(?,?) AND accepted=1',
        pid,
        invite,
        pid,
        invite,
      ))
    )
      return error('Choose a friend');
    key = code();
    const result = await db.execute({
      sql: `INSERT INTO live_rooms(code,created,host,invite)
      SELECT ?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM live_rooms WHERE host=? AND created>? AND closed=0
      AND (start IS NULL OR start+?>?))`,
      args: [key, ms, pid, invite, pid, ms - LOBBY, RACE_MS, ms],
    });
    if (!result.rowsAffected) {
      const active = await one(
        db,
        'SELECT code FROM live_rooms WHERE host=? AND closed=0 ORDER BY created DESC LIMIT 1',
        pid,
      );
      if (!active) return error('Try again');
      key = active.code;
    }
  }
  if (!/^[A-F0-9]{8}$/.test(key)) return error('Invalid room code');
  const read = () =>
    one(
      db,
      `SELECT r.*,p.name AS first,q.name AS second FROM live_rooms r
    JOIN players p ON p.id=r.host LEFT JOIN players q ON q.id=r.guest WHERE code=? AND created>?`,
      key,
      ms - LOBBY - 2 * RACE_MS,
    );
  let r = await read();
  if (!r || (!r.start && ms - r.created >= LOBBY)) return error('Room expired', 404);
  if (op === 'join') {
    await db.execute({
      sql: `UPDATE live_rooms SET guest=? WHERE code=? AND host<>? AND guest IS NULL
      AND (invite IS NULL OR invite=?) AND closed=0 AND start IS NULL`,
      args: [pid, key, pid, pid],
    });
    r = await read();
    if (r.guest !== pid && r.host !== pid) return error('Room unavailable', 409);
  }
  const slot = r.host === pid ? 'a' : r.guest === pid ? 'b' : null;
  if (op === 'start') {
    if (slot !== 'a' || !r.guest) return error('Waiting for host', 403);
    await db.execute({
      sql: 'UPDATE live_rooms SET start=? WHERE code=? AND start IS NULL AND closed=0',
      args: [ms + 6000, key],
    });
  }
  if (op === 'leave' && slot && !r.closed) {
    const other = slot === 'a' ? r.guest : r.host;
    await db.execute({
      sql: `UPDATE live_rooms SET closed=1,winner=CASE WHEN start IS NOT NULL AND start<=? THEN ? END
      WHERE code=? AND closed=0 AND (start IS NULL OR start+?>?)`,
      args: [ms, other, key, RACE_MS, ms],
    });
  }
  if (op === 'tick') {
    if (!slot) return error('Spectators cannot race', 403);
    const d = body.distance;
    if (!r.start || ms < r.start || !Number.isInteger(d) || d < 0 || d > RACE_M || d > 10 + (ms - r.start) * 0.034)
      return error('Invalid distance');
    const other = slot === 'a' ? 'b' : 'a';
    const done = body.out === true || d === RACE_M;
    // Conditional write chooses exactly one winner even for concurrent finishes.
    await db.execute({
      sql: `UPDATE live_rooms SET ${slot}=?,${slot}_done=?,
      closed=CASE WHEN ? OR (? AND ${other}_done) THEN 1 ELSE 0 END,
      winner=CASE WHEN ? OR (? AND ${other}_done AND ?>${other}) THEN ?
        WHEN ? AND ${other}_done AND ?<${other} THEN ${other === 'a' ? 'host' : 'guest'} END
      WHERE code=? AND closed=0 AND ${slot}_done=0 AND ${slot}<=? AND start+?>?`,
      args: [d, +done, +(d === RACE_M), +done, +(d === RACE_M), +done, d, pid, +done, d, key, d, RACE_MS, ms],
    });
  }
  if (['start', 'leave', 'tick'].includes(op)) r = await read();
  if (r.start && !r.closed && ms >= r.start + RACE_MS) {
    await db.execute({
      sql: 'UPDATE live_rooms SET closed=1,winner=CASE WHEN a>b THEN host WHEN b>a THEN guest END WHERE code=? AND closed=0',
      args: [key],
    });
    r = await read();
  }
  return ok({
    code: key,
    slot: op === 'watch' ? null : slot,
    now: now().getTime(),
    start: r.start,
    closed: !!r.closed,
    winner: r.winner === r.host ? 'a' : r.winner && r.winner === r.guest ? 'b' : null,
    a: { name: r.first, distance: r.a, out: !!r.a_done },
    b: { name: r.second, distance: r.b, out: !!r.b_done },
  });
}

export async function community(body) {
  const db = await getClient();
  const ms = now().getTime();
  if (body.op === 'watch') return room(db, -1, body, ms);
  const pid = TOKEN_RE.test(body.token ?? '') ? await playerIdForToken(db, hashToken(body.token)) : null;
  if (!pid || (await one(db, 'SELECT 1 FROM banned WHERE player_id=?', pid)))
    return error('Register a runner name first', 403);
  if (['host', 'join', 'start', 'tick', 'poll', 'leave'].includes(body.op)) return room(db, pid, body, ms);
  const name = String(body.name ?? '')
    .normalize('NFKC')
    .trim()
    .replace(/\s+/g, ' ');
  if (body.op === 'request') {
    const target = await one(
      db,
      `SELECT id FROM players WHERE name_key=? AND id<>? AND id ${valid}`,
      nameKey(name),
      pid,
    );
    if (!target) return error('Runner not found');
    await db.execute({
      sql: 'INSERT OR IGNORE INTO friendships(lo,hi,sender) VALUES (min(?,?),max(?,?),?)',
      args: [pid, target.id, pid, target.id, pid],
    });
  } else if (['accept', 'remove'].includes(body.op)) {
    if (!Number.isSafeInteger(body.id)) return error('Choose a friend');
    const args = [pid, body.id, pid, body.id];
    const condition = ' WHERE lo=min(?,?) AND hi=max(?,?)';
    await db.execute(
      body.op === 'accept'
        ? { sql: 'UPDATE friendships SET accepted=1' + condition + ' AND sender<>?', args: [...args, pid] }
        : { sql: 'DELETE FROM friendships' + condition, args },
    );
  } else if (body.op === 'profile') {
    if (!EMBLEMS.includes(body.emblem) || (body.region && !TEAMS.includes(body.region)))
      return error('Invalid profile');
    await db.execute({
      sql: `INSERT INTO runner_profiles(pid,emblem,region) VALUES (?,?,?)
      ON CONFLICT(pid) DO UPDATE SET emblem=excluded.emblem,region=excluded.region`,
      args: [pid, body.emblem, body.region || null],
    });
  } else if (['createClub', 'joinClub', 'leaveClub'].includes(body.op)) {
    let club = null;
    if (body.op === 'createClub') {
      if (!/^[\p{L}\p{N} .'-]{3,24}$/u.test(name)) return error('Use 3–24 letters or numbers');
      club = code();
      const insert = await db.execute({
        sql: 'INSERT OR IGNORE INTO running_clubs(code,name) VALUES (?,?)',
        args: [club, name],
      });
      if (!insert.rowsAffected) return error('Club name taken');
    } else if (body.op === 'joinClub') {
      club = String(body.code ?? '')
        .trim()
        .toUpperCase();
      if (!(await one(db, 'SELECT 1 FROM running_clubs WHERE code=?', club))) return error('Club not found');
    }
    await db.execute({
      sql: 'INSERT INTO runner_profiles(pid,club) VALUES (?,?) ON CONFLICT(pid) DO UPDATE SET club=excluded.club',
      args: [pid, club],
    });
  } else if (body.op !== 'home') return error('Unknown action');
  return home(db, pid, ms);
}
