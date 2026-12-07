-- Publishing through Meta's API (decided 2026-12-06): Pages and their Instagram accounts a workspace connected,
-- where each product posts, and the schedule of each post.

-- One row per Facebook Page the workspace can publish to. The Page token is AES-GCM encrypted with CRED_KEY.
CREATE TABLE meta_pages (
  workspace_id TEXT NOT NULL REFERENCES workspaces (id) ON DELETE CASCADE,
  page_id TEXT NOT NULL,
  name TEXT NOT NULL,
  token TEXT NOT NULL,
  ig_id TEXT,
  ig_username TEXT,
  connected_by TEXT REFERENCES users (id),
  connected_at INTEGER NOT NULL,
  PRIMARY KEY (workspace_id, page_id)
);

-- Where a product's posts go, and how many the weekly batch writes.
ALTER TABLE products ADD COLUMN fb_page_id TEXT;
ALTER TABLE products ADD COLUMN ig_id TEXT;
ALTER TABLE products ADD COLUMN posts_per_week INTEGER NOT NULL DEFAULT 5;

-- The editor's total score (higher is better), so posts can be ordered across days.
ALTER TABLE posts ADD COLUMN score INTEGER;
-- A scheduled post: when, who scheduled it, and per platform its state on Meta:
-- {"facebook": {"state": "scheduled"|"posted"|"failed", "id": "...", "url": "...", "error": "..."}, "instagram": {...}}
ALTER TABLE posts ADD COLUMN scheduled_at INTEGER;
ALTER TABLE posts ADD COLUMN scheduled_by TEXT REFERENCES users (id);
ALTER TABLE posts ADD COLUMN publish TEXT;
CREATE INDEX posts_scheduled ON posts (scheduled_at);
