import { json, requireUser, route } from "@/lib/api";
import { listIntegrations } from "@/lib/postiz";

export const GET = route(async () => {
  await requireUser();
  const integrations = await listIntegrations();
  return json({ integrations: integrations.filter((i) => !i.disabled) });
});
