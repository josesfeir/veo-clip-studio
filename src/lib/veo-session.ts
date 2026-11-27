import "server-only";
import { eq } from "drizzle-orm";
import { decrypt, encrypt } from "@/lib/crypto";
import { db, schema } from "@/lib/db";
import type { StorageState } from "@/lib/veo";

export async function loadVeoState(userId: string): Promise<StorageState | undefined> {
  const [row] = await db().select().from(schema.veoSessions).where(eq(schema.veoSessions.ownerId, userId));
  if (!row || !row.valid) return undefined;
  try {
    return JSON.parse(decrypt(row.encryptedState)) as StorageState;
  } catch {
    return undefined;
  }
}

export async function saveVeoState(userId: string, email: string, state: StorageState) {
  const encryptedState = encrypt(JSON.stringify(state));
  await db()
    .insert(schema.veoSessions)
    .values({ ownerId: userId, email, encryptedState, valid: true })
    .onConflictDoUpdate({
      target: schema.veoSessions.ownerId,
      set: { email, encryptedState, valid: true, updatedAt: new Date() },
    });
}
