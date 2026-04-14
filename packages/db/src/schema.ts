export const schemaSql = `
CREATE TABLE IF NOT EXISTS meetings (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  topic TEXT NOT NULL,
  workspace_directory TEXT,
  total_rounds INTEGER NOT NULL,
  current_round INTEGER NOT NULL DEFAULT 0,
  current_phase TEXT,
  status TEXT NOT NULL,
  summary TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_agents (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  name TEXT NOT NULL,
  role TEXT NOT NULL,
  kind TEXT NOT NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  cwd TEXT,
  api_key TEXT,
  base_url TEXT,
  system_prompt TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_resources (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  type TEXT NOT NULL,
  label TEXT NOT NULL,
  value TEXT NOT NULL,
  note TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_rounds (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  phase TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT,
  completed_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_speeches (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  phase TEXT NOT NULL,
  agent_id TEXT NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_votes (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  reviewer_agent_id TEXT NOT NULL,
  target_speech_id TEXT NOT NULL,
  value TEXT NOT NULL,
  comment TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_annotations (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT,
  round_index INTEGER,
  target_type TEXT NOT NULL,
  target_speech_id TEXT,
  target_claim_id TEXT,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_consensus (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_divergences (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS meeting_claims (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  source_speech_id TEXT NOT NULL,
  title TEXT NOT NULL,
  statement TEXT NOT NULL,
  category TEXT,
  status TEXT NOT NULL,
  merged_into_claim_id TEXT,
  created_by_agent_id TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS claim_judgements (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  reviewer_agent_id TEXT NOT NULL,
  claim_id TEXT NOT NULL,
  stance TEXT NOT NULL,
  confidence REAL NOT NULL,
  rationale TEXT NOT NULL,
  revised_statement TEXT,
  merge_into_claim_id TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS round_conclusions (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL,
  round_id TEXT NOT NULL,
  round_index INTEGER NOT NULL,
  summary TEXT NOT NULL,
  consensus_claim_ids TEXT NOT NULL,
  divergent_claim_ids TEXT NOT NULL,
  open_questions TEXT NOT NULL,
  next_focus TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS final_conclusion_reports (
  id TEXT PRIMARY KEY,
  meeting_id TEXT NOT NULL UNIQUE,
  overview TEXT NOT NULL,
  consensus TEXT NOT NULL,
  disagreements TEXT NOT NULL,
  pending_decisions TEXT NOT NULL,
  recommended_plan TEXT NOT NULL,
  decision_rationale TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_meeting_agents_meeting_id ON meeting_agents(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_resources_meeting_id ON meeting_resources(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_rounds_meeting_id ON meeting_rounds(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_speeches_meeting_id ON meeting_speeches(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_votes_meeting_id ON meeting_votes(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_annotations_meeting_id ON meeting_annotations(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_consensus_meeting_id ON meeting_consensus(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_divergences_meeting_id ON meeting_divergences(meeting_id);
CREATE INDEX IF NOT EXISTS idx_meeting_claims_meeting_id ON meeting_claims(meeting_id);
CREATE INDEX IF NOT EXISTS idx_claim_judgements_meeting_id ON claim_judgements(meeting_id);
CREATE INDEX IF NOT EXISTS idx_round_conclusions_meeting_id ON round_conclusions(meeting_id);
`;
