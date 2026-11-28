-- The pre-wedding film starts with its sound on (when the browser allows it).
ALTER TABLE "wedding" ADD COLUMN IF NOT EXISTS "video_sound" boolean DEFAULT false NOT NULL;
