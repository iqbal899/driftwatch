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
import { users } from "./users";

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
    triggeredBy: uuid("triggered_by")          // ADD: who ran this (null for scheduled)
      .references(() => users.id, { onDelete: "set null" }),
    triggerType: triggerTypeEnum("trigger_type")
      .notNull()
      .default("manual"),
    statusCode: integer("status_code"),        // already nullable — correct
    responseTimeMs: integer("response_time_ms"),
    passed: boolean("passed"),                 // already nullable — correct
    assertionResults: jsonb("assertion_results")
      .$type<unknown[]>(),                     // CHANGE: nullable, not default []
    contractDiff: jsonb("contract_diff"),
    responseBody: text("response_body"),       // CHANGE: text not jsonb
    errorMessage: text("error_message"),
    runAt: timestamp("run_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("test_runs_endpoint_id_run_at_idx")  // CHANGE: composite index
      .on(table.endpointId, table.runAt),
  ],
);