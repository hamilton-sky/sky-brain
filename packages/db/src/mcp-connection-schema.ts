import { pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { user } from "./auth-schema.ts";

/** Durable barrier between disconnected grants and future grants for the same registration. */
export const mcpConnectionGenerations = pgTable(
  "mcp_connection_generations",
  {
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    // A CIMD client can register its URL again after its registration row is removed.
    clientId: text("client_id").notNull(),
    generation: uuid("generation").notNull(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.clientId] })],
);
