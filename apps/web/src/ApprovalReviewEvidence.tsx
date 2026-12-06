import { Badge } from "panel-frame-ui";
import type { ApprovalItem } from "./api.ts";
import { revisionChanges } from "./approvalReview.ts";
import { useT } from "./i18n/index.ts";

export function ReviewEvidence({ item }: { item: ApprovalItem }) {
  const t = useT();
  const { conflict, revision } = item;
  const changes = revision && revisionChanges(revision);
  return (
    <>
      {conflict && (
        <div className="approval-conflict">
          <Badge tone="warning">{t("approval.conflict")}</Badge>
          <strong dir="auto">
            <a href={`/docs/${conflict.id}`}>{conflict.title}</a>
          </strong>
          {revision?.base_id !== conflict.id && (
            <p className="approval-review-text" dir="auto">
              {conflict.body}
            </p>
          )}
        </div>
      )}
      {revision && changes && (
        <div className="approval-versions">
          <div>
            <strong>{t("approval.previous")}</strong>
            <p className="approval-review-text" dir="auto">
              {revision.previous}
            </p>
            {changes.removed && (
              <>
                <strong>{t("approval.removed")}</strong>
                <p className="approval-review-text" dir="auto">
                  <del>{changes.removed}</del>
                </p>
              </>
            )}
          </div>
          <div>
            <strong>{t("approval.proposed")}</strong>
            <p className="approval-review-text" dir="auto">
              {revision.proposed}
            </p>
            {changes.added && (
              <>
                <strong>{t("approval.added")}</strong>
                <p className="approval-review-text" dir="auto">
                  <ins>{changes.added}</ins>
                </p>
              </>
            )}
          </div>
        </div>
      )}
    </>
  );
}
