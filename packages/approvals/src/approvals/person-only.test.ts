// Package test: deciding an approval asks the policy in the use case (hard rule 3).
import {
  AT,
  NO_SUCH_ID,
  personOnlyCases,
} from "@sky-brain/kernel/policy/policy-testing";
import { approvalUseCases } from "./approvals-use-cases.ts";

personOnlyCases("deciding an approval", [
  [
    "approve it",
    (db, ctx) =>
      approvalUseCases({ db }).decide(ctx, NO_SUCH_ID, "approved", {}, AT),
  ],
  [
    "reject it",
    (db, ctx) =>
      approvalUseCases({ db }).decide(ctx, NO_SUCH_ID, "rejected", {}, AT),
  ],
]);
