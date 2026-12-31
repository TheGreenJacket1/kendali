DROP TRIGGER IF EXISTS trg_single_active_activity ON activities;
DROP FUNCTION IF EXISTS handle_single_active_activity();
DROP INDEX IF EXISTS unique_active_activity_per_org;
