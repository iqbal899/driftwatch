import {
  pgEnum,
  pgTable,
  uuid,
  integer,
  boolean,
  jsonb,
  text,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { endpoints } from "./endpoints";

export const triggerTypeEnum = pgEnum("trigger_type", [
  "manual",
  "scheduled",
]);

export const testRuns = pgTable(
  "test_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    endpointId: uuid("endpoint_id")
      .notNull()
      .references(() => endpoints.id, { onDelete: "cascade" }),
    triggerType: triggerTypeEnum("trigger_type")
      .notNull()
      .default("manual"),
    statusCode: integer("status_code"),
    responseTimeMs: integer("response_time_ms"),
    passed: boolean("passed"),
    assertionResults: jsonb("assertion_results")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    contractDiff: jsonb("contract_diff"),
    responseBody: jsonb("response_body"),
    errorMessage: text("error_message"),
    runAt: timestamp("run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("test_runs_endpoint_id_idx").on(table.endpointId),
  ],
);
