ALTER TABLE "invites" ADD COLUMN "identity_ids" uuid[];--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "identity_ids" uuid[];--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "capture_hat_id" uuid;--> statement-breakpoint
UPDATE entries e
SET capture_hat_id = COALESCE(
  (SELECT v.capture_hat_id FROM entry_versions v WHERE v.entry_id = e.id ORDER BY v.version DESC LIMIT 1),
  m.hat_id
)
FROM memories m
WHERE m.id = e.memory_id AND e.capture_hat_id IS NULL;
