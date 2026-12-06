import { Alert, Button, Skeleton } from "panel-frame-ui";
import type { BrainWorkspace, ReceivedWorkspaceInvite } from "./api.ts";
import { useT } from "./i18n/index.ts";

export type InviteList =
  | { state: "loading" }
  | { state: "error" }
  | { state: "ready"; invites: ReceivedWorkspaceInvite[] };

export function BrainChooser(props: {
  workspaces: BrainWorkspace[];
  personal?: BrainWorkspace;
  active?: BrainWorkspace;
  invites: InviteList;
  accepting: boolean;
  acceptError: boolean;
  onPick: (workspace: BrainWorkspace) => void;
  onAccept: (invite: ReceivedWorkspaceInvite) => void;
  onRetryInvites: () => void;
}) {
  const t = useT();
  const { workspaces, personal, active, invites, accepting, acceptError } =
    props;

  return (
    <div className="brain-choices">
      {workspaces.map((brain) => (
        <div key={brain.id} className="brain-choice">
          <div className="brain-choice-name">
            <strong>{brain.name}</strong>
            <span className="muted">
              {t(
                brain.id === personal?.id
                  ? "chooseBrain.personal"
                  : "chooseBrain.shared",
              )}
            </span>
          </div>
          {brain.id === active?.id ? (
            <span className="muted">{t("chooseBrain.current")}</span>
          ) : (
            <Button
              variant="secondary"
              disabled={accepting}
              onClick={() => props.onPick(brain)}
            >
              {t(
                !active && brain.id === personal?.id
                  ? "chooseBrain.continuePersonal"
                  : "chooseBrain.open",
              )}
            </Button>
          )}
        </div>
      ))}

      {invites.state === "loading" ? (
        <Skeleton />
      ) : invites.state === "error" ? (
        <div>
          <Alert tone="error">{t("chooseBrain.invitesError")}</Alert>
          <Button
            variant="secondary"
            disabled={accepting}
            onClick={props.onRetryInvites}
          >
            {t("chooseBrain.retry")}
          </Button>
        </div>
      ) : (
        <>
          {!workspaces.length && !invites.invites.length && (
            <p>{t("chooseBrain.empty")}</p>
          )}
          {invites.invites.length > 0 && (
            <h2 className="brain-choices-heading">
              {t("chooseBrain.invitations")}
            </h2>
          )}
          {invites.invites.map((invite) => (
            <div key={invite.id} className="brain-choice">
              <div className="brain-choice-name">
                <strong>{invite.workspace_name}</strong>
                {invite.inviter_name && (
                  <span className="muted">
                    {t("chooseBrain.invitedBy", { name: invite.inviter_name })}
                  </span>
                )}
                <span className="muted">
                  {t(
                    invite.role === "editor"
                      ? "team.editorName"
                      : "team.viewerName",
                  )}
                  {" · "}
                  {invite.identity_ids === null
                    ? t("team.allIdentities")
                    : invite.identity_names?.join(", ") || t("team.identity")}
                </span>
              </div>
              <Button
                disabled={accepting}
                onClick={() => props.onAccept(invite)}
              >
                {t("chooseBrain.acceptOpen")}
              </Button>
            </div>
          ))}
        </>
      )}
      {acceptError && (
        <Alert tone="error">{t("chooseBrain.acceptError")}</Alert>
      )}
    </div>
  );
}
