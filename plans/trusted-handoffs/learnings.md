# Learnings for trusted handoffs

Append dated findings under the relevant ticket number as work proceeds.

- (01, 2026-12-06) Run the real PostgreSQL invitation and task races in the same Vitest file so only one setup migrates an empty disposable database. Use separate pools for the invite contenders.

- (02, 2026-12-06) The old and new Approvals bundles can use the same disposable fixture server. Build the pinned baseline under ignored node_modules and run both with the browser checks in bench/trusted-handoffs/README.md.
