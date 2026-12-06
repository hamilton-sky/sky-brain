-- Read-only psql export. Set workspace_id, trial_start and as_of with -v.
-- For a workspace shared with unrelated work, add a filter for the privately logged pilot
-- entry IDs to the originals CTE before exporting. Keep the resulting JSON private.
SET TIME ZONE 'UTC';

WITH originals AS (
  SELECT DISTINCT ON (log.workspace_id, log.target_id)
         log.workspace_id, log.target_id, log.at, log.seq
  FROM audit_log AS log
  JOIN memories AS inbox
    ON inbox.id::text = log.details->>'memory_id'
    AND inbox.workspace_id = log.workspace_id
    AND inbox.layer = 'short'
  WHERE log.workspace_id = :'workspace_id'::uuid
    AND log.action = 'entry.capture'
    AND log.actor LIKE 'agent:%'
    AND log.details->>'trust' IN ('proposed', 'quarantined')
    AND log.target_id IS NOT NULL
  ORDER BY log.workspace_id, log.target_id, log.at, log.seq
), captures AS (
  SELECT *
  FROM originals
  WHERE at >= :'trial_start'::timestamptz
    AND at < :'trial_start'::timestamptz + interval '336 hours'
    AND at <= :'as_of'::timestamptz
), reviews AS (
  SELECT log.workspace_id AS workspace, log.target_id AS entry, log.at, log.actor,
         log.action, log.details->>'trust' AS trust
  FROM captures
  JOIN audit_log AS log
    ON log.workspace_id = captures.workspace_id
    AND log.target_id = captures.target_id
    AND (log.at, log.seq) >= (captures.at, captures.seq)
  WHERE log.at <= :'as_of'::timestamptz
    AND log.actor LIKE 'human:%'
    AND log.action IN ('entry.approve', 'entry.reject', 'entry.revise')
)
SELECT json_build_object(
  'captures', COALESCE((
    SELECT json_agg(json_build_object('workspace', workspace_id, 'entry', target_id, 'at', at))
    FROM captures
  ), '[]'::json),
  'reviews', COALESCE((SELECT json_agg(reviews) FROM reviews), '[]'::json)
);
