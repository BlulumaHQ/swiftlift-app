-- Short preview links: swiftlift.app/p/<business>-<code>. Made once, when a project's previews are ready, and never changed after.
ALTER TABLE public.projects
  ADD COLUMN IF NOT EXISTS preview_slug text,
  ADD COLUMN IF NOT EXISTS preview_owner_key text;
CREATE UNIQUE INDEX IF NOT EXISTS projects_preview_slug_key ON public.projects (preview_slug);

CREATE OR REPLACE FUNCTION public.set_preview_slug() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
  abc constant text := '23456789abcdefghjkmnpqrstuvwxyz';
  base text;
  code text := '';
  b bytea;
BEGIN
  IF NEW.preview_slug IS NOT NULL OR (NEW.preview_a_url IS NULL AND coalesce(NEW.auto_status, '') NOT IN ('sending', 'sent')) THEN
    RETURN NEW;
  END IF;
  base := trim(both '-' from regexp_replace(regexp_replace(translate(lower(coalesce(NEW.business_name, '')), 'àáâãäåçèéêëìíîïñòóôõöùúûüýÿ', 'aaaaaaceeeeiiiinooooouuuuyy'), '[''’.]', '', 'g'), '[^a-z0-9]+', '-', 'g'));
  IF length(base) < 2 THEN -- no name, or a name without Latin letters: use the website address
    base := regexp_replace(lower(coalesce(NEW.source_url, '')), '^(https?://)?(www\.)?', '');
    base := trim(both '-' from regexp_replace(split_part(split_part(base, '/', 1), '.', 1), '[^a-z0-9]+', '-', 'g'));
  END IF;
  IF length(base) > 28 THEN base := regexp_replace(left(base, 29), '-[^-]*$', ''); END IF;
  base := trim(both '-' from left(base, 28));
  IF length(base) < 2 THEN base := 'website'; END IF;
  b := extensions.gen_random_bytes(12);
  FOR i IN 0..5 LOOP
    code := code || substr(abc, 1 + ((get_byte(b, i * 2) * 256 + get_byte(b, i * 2 + 1)) % 31), 1);
  END LOOP;
  NEW.preview_slug := base || '-' || code;
  NEW.preview_owner_key := encode(extensions.gen_random_bytes(12), 'hex');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.set_preview_slug() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS projects_preview_slug ON public.projects;
CREATE TRIGGER projects_preview_slug BEFORE INSERT OR UPDATE ON public.projects
  FOR EACH ROW EXECUTE FUNCTION public.set_preview_slug();

-- Previews already sent get a short link too; their old links keep working.
UPDATE public.projects SET preview_slug = NULL WHERE preview_a_url IS NOT NULL AND preview_slug IS NULL;

-- Visitors could list every project id with the public key, and an id opens that client's preview. Nothing needs this any more:
-- /client-upgrades only showed the project code, and hides that line without it.
REVOKE SELECT ON public.projects FROM anon, authenticated;
REVOKE SELECT (id, project_code) ON public.projects FROM anon, authenticated;
DROP POLICY IF EXISTS "anon read project code" ON public.projects;
DROP POLICY IF EXISTS "Allow anon select" ON public.projects;
DROP POLICY IF EXISTS "Allow authenticated select" ON public.projects;
