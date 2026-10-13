import {
  pgEnum,
  pgTable,
  uuid,
  varchar,
  text,
  jsonb,
  boolean,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { projects } from "./projects";

export const httpMethodEnum = pgEnum("http_method", [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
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
    body: jsonb("body"),
    authConfig: jsonb("auth_config").$type<Record<string, unknown>>(),
    assertions: jsonb("assertions")
      .$type<unknown[]>()
      .notNull()
      .default([]),
    contract: jsonb("contract"),
    scheduleCron: varchar("schedule_cron", { length: 100 }),
    isActive: boolean("is_active").notNull().default(true),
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
  ],
);
