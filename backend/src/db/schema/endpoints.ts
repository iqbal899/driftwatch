import {
  pgEnum,
  pgTable,
  uuid,
  varchar,
  text,
  jsonb,
  boolean,
  integer,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { projects } from "./projects";

import type { AuthConfig } from "../types";

export const httpMethodEnum = pgEnum("http_method", [
  "GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS",
]);

export const bodyTypeEnum = pgEnum("body_type", [
  "json", "form", "text", "none",
]);

export const endpoints = pgTable(
  "endpoints",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 255 }).notNull(),
    url: text("url").notNull(),
    method: httpMethodEnum("method").notNull().default("GET"),
    headers: jsonb("headers")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    queryParams: jsonb("query_params")
      .$type<Record<string, string>>()
      .notNull()
      .default({}),
    bodyType: bodyTypeEnum("body_type").notNull().default("none"), // ADD: tells executor how to serialize body
    body: jsonb("body"),
    authConfig: jsonb("auth_config").$type<AuthConfig>(),          // typed below
    assertions: jsonb("assertions")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    contract: jsonb("contract"),
    contractUpdatedAt: timestamp("contract_updated_at", {          // ADD: when was baseline last set?
      withTimezone: true,
    }),
    scheduleCron: varchar("schedule_cron", { length: 100 }),
    isActive: boolean("is_active").notNull().default(false),       // CHANGE: default false, not true
    timeoutMs: integer("timeout_ms").notNull().default(10000),     // ADD: per-endpoint timeout
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),   // ADD: dashboard convenience
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("endpoints_project_id_idx").on(table.projectId),
    index("endpoints_is_active_idx").on(table.isActive),          // ADD: scheduler queries active endpoints
  ],
);