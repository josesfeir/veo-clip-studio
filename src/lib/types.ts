import type { EditState } from "@/lib/edit";

/** Formas JSON que devuelven las API routes (fechas como string). */
export type ClipDTO = {
  id: string;
  matchId: string | null;
  title: string;
  description: string | null;
  source: string;
  sourceUrl: string;
  processedUrl: string | null;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  width: number | null;
  height: number | null;
  status: string;
  edit: EditState | null;
  reviewNotes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type MatchDTO = {
  id: string;
  name: string;
  competition: string | null;
  matchDate: string | null;
  veoUrl: string | null;
};

export type PublicationDTO = {
  id: string;
  clipId: string;
  integrationName: string | null;
  platform: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  errorMessage: string | null;
  createdAt: string;
};

export type IntegrationDTO = { id: string; name: string; identifier: string; picture?: string };
