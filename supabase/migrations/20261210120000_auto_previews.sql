-- Auto previews: a lead arrives → homepage concept(s) are generated, checked and emailed automatically.
CREATE TABLE IF NOT EXISTS public.auto_previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  version text NOT NULL CHECK (version IN ('A','B')),
  status text NOT NULL DEFAULT 'queued',
  html text,
  qc jsonb,
  error text,
  model text,
  input_tokens int,
  output_tokens int,
  cost_usd numeric(10,4),
  started_at timestamptz,
  finished_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (project_id, version)
);
ALTER TABLE public.auto_previews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS auto_status text,
  ADD COLUMN IF NOT EXISTS auto_started_at timestamptz,
  ADD COLUMN IF NOT EXISTS chosen_at timestamptz;
