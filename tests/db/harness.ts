import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(__dirname, "..", "..");
const migrationsDir = join(root, "supabase", "migrations");

export const ADMIN = { sub: "00000000-0000-0000-0000-0000000000a1", email: "garenadario3@gmail.com" };
export const USER = { sub: "00000000-0000-0000-0000-0000000000b2", email: "cliente@example.com" };

export async function freshDb(opts: { withSeed?: boolean; withTestData?: boolean; runTwice?: boolean } = {}) {
  const db = new PGlite();
  await db.exec(readFileSync(join(__dirname, "supabase-stub.sql"), "utf8"));
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  const passes = opts.runTwice ? 2 : 1;
  for (let i = 0; i < passes; i++) {
    for (const f of files) await db.exec(readFileSync(join(migrationsDir, f), "utf8"));
    if (opts.withSeed !== false) await db.exec(readFileSync(join(root, "supabase", "seed.sql"), "utf8"));
  }
  if (opts.withTestData) await db.exec(readFileSync(join(root, "supabase", "test-data", "test_data.sql"), "utf8"));
  return db;
}

type Who = "postgres" | "anon" | { sub: string; email: string };

/** Corre SQL como um papel (anon / authenticated com claims / superuser) dentro de uma transacção. */
export async function as<T = Record<string, unknown>>(db: PGlite, who: Who, sql: string, params: unknown[] = []) {
  return db.transaction(async (tx) => {
    if (who === "anon") {
      await tx.exec(`set local role anon; select set_config('request.jwt.claims', '{"role":"anon"}', true);`);
    } else if (who !== "postgres") {
      const claims = JSON.stringify({ sub: who.sub, email: who.email, role: "authenticated" }).replace(/'/g, "''");
      await tx.exec(`set local role authenticated; select set_config('request.jwt.claims', '${claims}', true);`);
    }
    const res = await tx.query<T>(sql, params);
    return res.rows;
  });
}

export async function expectError(p: Promise<unknown>, match: RegExp) {
  try {
    await p;
  } catch (e) {
    const msg = (e as Error).message;
    if (!match.test(msg)) throw new Error(`erro inesperado: ${msg}`);
    return msg;
  }
  throw new Error(`esperava erro ${match}`);
}
