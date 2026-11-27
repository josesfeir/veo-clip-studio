export type User = {
  id: string;
  email: string;
  full_name?: string;
  is_active: boolean;
  is_superuser: boolean;
};

export type Match = {
  id: string;
  owner_id: string;
  name: string;
  competition?: string;
  match_date?: string;
  venue?: string;
  veo_match_id?: string;
  veo_match_url?: string;
  veo_team_home?: string;
  veo_team_away?: string;
  created_at: string;
  updated_at: string;
};

export type ClipTemplate = "goal" | "highlight" | "save";
export type CropMode = "central" | "configurable" | "dynamic" | "blurred-background";
export type ClipStatus =
  | "imported"
  | "processing"
  | "processed"
  | "error"
  | "approved"
  | "rejected"
  | "published";

export type Clip = {
  id: string;
  owner_id: string;
  match_id?: string;
  title: string;
  description?: string;
  template: ClipTemplate;
  crop_mode: CropMode;
  slow_motion: boolean;
  add_music: boolean;
  add_text_overlay: boolean;
  source_file_path?: string;
  processed_file_path?: string;
  thumbnail_path?: string;
  duration_seconds?: number;
  width?: number;
  height?: number;
  fps?: number;
  status: ClipStatus;
  approved_by?: string;
  approved_at?: string;
  review_notes?: string;
  created_at: string;
  updated_at: string;
};

export type PublicationPlatform = "tiktok" | "instagram" | "youtube";
export type PublicationStatus =
  | "pending"
  | "sending"
  | "published"
  | "error"
  | "scheduled";

export type Publication = {
  id: string;
  owner_id: string;
  clip_id: string;
  platform: PublicationPlatform;
  channel_id?: string;
  status: PublicationStatus;
  scheduled_at?: string;
  published_at?: string;
  postiz_post_id?: string;
  platform_post_id?: string;
  platform_post_url?: string;
  error_message?: string;
  error_code?: string;
  created_at: string;
  updated_at: string;
};
