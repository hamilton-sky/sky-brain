CREATE TABLE "mcp_connection_generations" (
	"user_id" text NOT NULL,
	"client_id" text NOT NULL,
	"generation" uuid NOT NULL,
	CONSTRAINT "mcp_connection_generations_user_id_client_id_pk" PRIMARY KEY("user_id","client_id")
);
--> statement-breakpoint
ALTER TABLE "mcp_connection_generations" ADD CONSTRAINT "mcp_connection_generations_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;