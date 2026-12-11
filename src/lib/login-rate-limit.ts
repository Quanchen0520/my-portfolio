import { getSql } from "./db";

// 同一個 IP 在 WINDOW 內失敗 MAX_FAILURES 次，就鎖定 LOCK 的時間
const MAX_FAILURES = 5;
const WINDOW = "15 minutes";
const LOCK = "15 minutes";

let tableReady: Promise<unknown> | null = null;

function ensureTable() {
  if (!tableReady) {
    const sql = getSql();
    tableReady = sql`
      CREATE TABLE IF NOT EXISTS login_attempts (
        ip TEXT PRIMARY KEY,
        failures INTEGER NOT NULL DEFAULT 0,
        first_failed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        locked_until TIMESTAMPTZ
      )
    `.catch((err) => {
      tableReady = null;
      throw err;
    });
  }
  return tableReady;
}

export function getClientIp(request: Request) {
  return (
    request.headers.get("x-real-ip") ??
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
    "unknown"
  );
}

/** 若目前被鎖定，回傳剩餘秒數；否則回傳 0。 */
export async function getLockSeconds(ip: string): Promise<number> {
  await ensureTable();
  const sql = getSql();
  const rows = (await sql`
    SELECT CEIL(EXTRACT(EPOCH FROM (locked_until - now())))::int AS seconds
    FROM login_attempts
    WHERE ip = ${ip} AND locked_until > now()
  `) as { seconds: number }[];
  return rows[0]?.seconds ?? 0;
}

/** 記錄一次失敗；回傳這次失敗後是否進入鎖定。 */
export async function recordFailure(ip: string): Promise<boolean> {
  await ensureTable();
  const sql = getSql();
  const rows = (await sql`
    INSERT INTO login_attempts (ip, failures, first_failed_at)
    VALUES (${ip}, 1, now())
    ON CONFLICT (ip) DO UPDATE SET
      failures = CASE
        WHEN login_attempts.first_failed_at < now() - ${WINDOW}::interval THEN 1
        ELSE login_attempts.failures + 1
      END,
      first_failed_at = CASE
        WHEN login_attempts.first_failed_at < now() - ${WINDOW}::interval THEN now()
        ELSE login_attempts.first_failed_at
      END,
      locked_until = CASE
        WHEN login_attempts.first_failed_at >= now() - ${WINDOW}::interval
          AND login_attempts.failures + 1 >= ${MAX_FAILURES}
        THEN now() + ${LOCK}::interval
        ELSE login_attempts.locked_until
      END
    RETURNING locked_until > now() AS locked
  `) as { locked: boolean | null }[];
  return rows[0]?.locked === true;
}

export async function clearFailures(ip: string) {
  await ensureTable();
  const sql = getSql();
  await sql`DELETE FROM login_attempts WHERE ip = ${ip}`;
}
