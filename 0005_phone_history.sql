CREATE INDEX inkwork_phone_tasks_backup ON inkwork_phone_tasks(created_at, id);
--> statement-breakpoint
CREATE INDEX inkwork_phone_tasks_expiry ON inkwork_phone_tasks(device_id, acknowledged, expires_at);
