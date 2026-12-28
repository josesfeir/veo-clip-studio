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
  accountName: string | null;
  platform: string;
  content: string;
  status: string;
  scheduledAt: string | null;
  externalUrl: string | null;
  errorMessage: string | null;
  options: { instagramFormat?: "reel" | "story"; facebookFormat?: "reel" | "story" } | null;
  createdAt: string;
};

export type SocialAccountDTO = {
  id: string;
  platform: "youtube" | "tiktok" | "instagram" | "facebook";
  name: string;
  avatarUrl: string | null;
  expiresAt: string | null;
};

export type PlatformStatusDTO = {
  platform: SocialAccountDTO["platform"];
  label: string;
  configured: boolean;
  envVars: string[];
  redirectUri: string;
};
