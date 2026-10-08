DriftWatch DB - Remaining Tables

Please implement these two tables:
endpoints
id, project_id, name, url, method, headers, query_params, body, auth_config, assertions, contract, schedule_cron, is_active, created_at, updated_at

test_runs
id, endpoint_id, trigger_type, status_code, response_time_ms, passed, assertion_results, contract_diff, response_body, error_message, run_at

Use PostgreSQL + Drizzle ORM. Use UUIDs for IDs, JSONB for configuration/results, and foreign keys where applicable. Do not create additional tables.
endpoints.project_id → projects.id
test_runs.endpoint_id → endpoints.id
Use appropriate enums for HTTP method and trigger type.

After this we will have a discussion on our endpoints