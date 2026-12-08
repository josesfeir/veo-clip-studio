import "server-only";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

let _db: NodePgDatabase<typeof schema> | null = null;

/**
 * Cliente de Postgres estándar (node-postgres). Sirve para el Postgres de
 * EasyPanel y para cualquier otro, Neon incluido: la conexión sale de
 * DATABASE_URL. El pool se crea una vez por proceso (servidor de larga vida).
 */
export function db() {
  if (!_db) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL no está configurada");
    _db = drizzle(new Pool({ connectionString: url, max: 10 }), { schema });
  }
  return _db;
}

export { schema };
