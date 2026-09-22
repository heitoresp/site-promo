import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

describe("schema Supabase recriável", () => {
  const db = new PGlite({ extensions: { pg_trgm, unaccent } });

  beforeAll(async () => {
    await db.exec(`
      create schema auth;
      create table auth.users(id uuid primary key, raw_user_meta_data jsonb, email text);
      create role anon; create role authenticated; create role service_role;
      create function auth.uid() returns uuid language sql stable as 'select null::uuid';
    `);
    await db.exec(await readFile(path.join(process.cwd(), "supabase/schema.sql"), "utf8"));
    const dir = path.join(process.cwd(), "supabase/migrations");
    for (const arquivo of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) {
      await db.exec(await readFile(path.join(dir, arquivo), "utf8"));
    }
  }, 30_000);

  afterAll(() => db.close());

  it("aplica schema e todas as migrations em banco vazio", async () => {
    const result = await db.query<{ total: number }>("select count(*)::int total from information_schema.tables where table_schema='public'");
    expect(result.rows[0].total).toBeGreaterThanOrEqual(12);
  });

  it("impõe preço, status e URL coerentes", async () => {
    await expect(db.exec(`insert into promos(titulo,preco_promo,link_afiliado,ativo,status)
      values('inválida',-1,'javascript:x',true,'pendente')`)).rejects.toThrow();
  });

  it("mantém voto idempotente e agregado", async () => {
    const user = "10000000-0000-4000-8000-000000000001";
    const promo = "20000000-0000-4000-8000-000000000002";
    await db.exec(`insert into auth.users(id,email,raw_user_meta_data) values('${user}','teste@example.com','{}');
      insert into promos(id,titulo,preco_promo,link_afiliado,ativo,status) values('${promo}','Produto',99.90,'https://example.com/p',true,'ativo');
      select * from definir_voto('${user}','${promo}','quente');
      select * from definir_voto('${user}','${promo}','quente');`);
    const result = await db.query<{ total: number }>(`select count(*)::int total from votos where user_id='${user}' and promo_id='${promo}'`);
    expect(result.rows[0].total).toBe(1);
  });
});
