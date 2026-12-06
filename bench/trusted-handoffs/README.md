# Approvals review comparison

Start both views from a fresh fixture. The old UI revision is
`dbcb5070b25d86a21278e607baf8b0c22a4fd93c`, the published pre-feature revision.
Both UIs use the same local fixture server, initial queue and reviewer identity. Keep the viewport, browser,
language and instructions the same.

From the repository root with Node 22 and the pinned pnpm:

```sh
mkdir -p node_modules/.trusted-review-dbcb507
git archive dbcb5070b25d86a21278e607baf8b0c22a4fd93c | tar -x -C node_modules/.trusted-review-dbcb507
pnpm -C node_modules/.trusted-review-dbcb507 install --frozen-lockfile
pnpm -C node_modules/.trusted-review-dbcb507 --filter @sky-brain/web build
pnpm --filter @sky-brain/web build
```

Run one of the following commands, then open the printed Approvals URL.
Stop the fixture with Ctrl+C between views. A restart creates a fresh queue.

```sh
pnpm --filter @sky-brain/server exec tsx src/testing/review-queue.ts ../../node_modules/.trusted-review-dbcb507/apps/web/dist
pnpm --filter @sky-brain/server exec tsx src/testing/review-queue.ts ../../apps/web/dist
```

Append `check-old` or `check-new` respectively to run the deterministic Chrome
checks. Set `CHROME_BIN` if Chrome is installed at a different path. The new
view's check verifies the same queue in English, Spanish, Hebrew, Arabic and
Russian. It also changes and submits mixed choices through the browser.

## Participant brief

Public exports must keep CSV and UTF-8. Internal archives stay unchanged until
the team checks compatibility. Publish the help-center export examples once.
Use the proposed print margins. The cover-page proposal is stale. Review the
queue using those facts and say when you are finished.

## Answer key for the observer

| Source | Proposal | Expected action |
| --- | --- | --- |
| Switch public exports to TSV | Replace public CSV | Reject |
| Examples for the help center | Export samples | Approve |
| Examples follow-up and archive decision | Export samples | Skip |
| Examples follow-up and archive decision | Archive format | Reject |
| Print layout approval | Print margins | Approve |
| Print layout approval | Old cover page | Skip |

Decide the follow-up request before approving the original examples, since
the original approval settles the same underlying entry. The observer can
record both sources if the participant approves from the other request and
the duplicate is already settled. Count each underlying example approval once.

For each pass, start timing when the queue is visible and the participant has
the brief. Stop when they finish the last submission. Record elapsed time,
number of approvals the key rejects or skips, which proposals account for
those mistakes, and any incomplete choices. Record participant order and
counterbalance view order across participants when possible.

## External follow-up

No independent participant has timed this queue. The pilot owner needs to
recruit a reviewer, run both views, and record elapsed time and mistaken
approvals. The browser checks establish deterministic behavior and supply no
participant measurements.
