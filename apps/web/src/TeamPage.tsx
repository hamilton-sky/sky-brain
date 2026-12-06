// Workspace membership and invitations, available to workspace owners.
import {
  Alert,
  Button,
  EmptyState,
  PageHeader,
  Select,
  TextField,
} from "panel-frame-ui";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  api,
  type Hat,
  type Me,
  type WorkspaceInvite,
  type WorkspaceMember,
} from "./api.ts";

import { useT } from "./i18n/index.ts";

export function TeamPage({ me }: { me: Me }) {
  const t = useT();
  const workspaces = me.workspaces.filter((w) => w.role === "owner");
  const workspaceId = workspaces[0]?.id;
  const [members, setMembers] = useState<WorkspaceMember[] | null>(null);
  const [membersError, setMembersError] = useState(false);
  const [invites, setInvites] = useState<WorkspaceInvite[] | null>(null);
  const [identities, setIdentities] = useState<Hat[]>([]);
  const [identityIds, setIdentityIds] = useState<string[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"editor" | "viewer">("editor");
  const [busy, setBusy] = useState(false);
  const [sendingId, setSendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<"success" | "warning">(
    "success",
  );

  const load = useCallback(() => {
    if (!workspaceId) return;
    setInvites(null);
    api.invites(workspaceId).then(setInvites, (e: Error) => {
      setError(e.message);
      setInvites([]);
    });
  }, [workspaceId]);
  const loadMembers = useCallback(() => {
    if (!workspaceId) return;
    setMembersError(false);
    api.members(workspaceId).then(setMembers, () => setMembersError(true));
  }, [workspaceId]);
  useEffect(load, [load]);
  useEffect(loadMembers, [loadMembers]);
  useEffect(() => {
    if (!workspaceId) return;
    setIdentityIds([]);
    api.hats(workspaceId).then(setIdentities, () => setIdentities([]));
  }, [workspaceId]);

  if (!workspaceId) {
    return (
      <EmptyState
        title={t("team.ownerRequired")}
        description={t("team.ownerOnly")}
      />
    );
  }

  async function addInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!workspaceId) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.createInvite(
        workspaceId,
        email,
        role,
        identityIds.length === 0 ? null : identityIds,
      );
      setEmail("");
      setMessageTone(result.email_sent ? "success" : "warning");
      setMessage(
        result.email_sent
          ? t("team.sentHelp", { email: result.invite.email })
          : t("team.saved", { email: result.invite.email }),
      );
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function sendEmail(inviteId: string) {
    setSendingId(inviteId);
    setError(null);
    setMessage(null);
    try {
      const result = await api.sendInviteEmail(inviteId);
      setMessageTone("success");
      setMessage(t("team.sent", { email: result.invite.email }));
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSendingId(null);
    }
  }

  async function revoke(inviteId: string) {
    setError(null);
    setMessage(null);
    try {
      const { state } = await api.revokeInvite(inviteId);
      setMessageTone(state === "accepted" ? "warning" : "success");
      setMessage(t(state === "accepted" ? "team.accepted" : "team.cancelled"));
      load();
      if (state === "accepted") loadMembers();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <PageHeader title={t("team.title")} description={t("team.description")} />
      <section className="pf-card form" aria-labelledby="team-members">
        <h2 id="team-members">{t("team.members")}</h2>
        {membersError ? (
          <Alert tone="error">{t("team.membersFailed")}</Alert>
        ) : members === null ? (
          <p>{t("team.loading")}</p>
        ) : members.length === 0 ? (
          <p>{t("team.noMembers")}</p>
        ) : (
          <ul>
            {members.map((member) => (
              <li key={member.user_id}>
                <strong>
                  {member.name || member.email || t("team.unnamedMember")}
                </strong>
                {member.name &&
                  member.email &&
                  member.name !== member.email && (
                    <span> ({member.email})</span>
                  )}
                {" · "}
                {t(
                  member.role === "owner"
                    ? "team.ownerName"
                    : member.role === "editor"
                      ? "team.editorName"
                      : "team.viewerName",
                )}
                {" · "}
                {member.identity_names === null
                  ? t("team.allIdentities")
                  : member.identity_names.join(", ") || t("team.noIdentities")}
              </li>
            ))}
          </ul>
        )}
      </section>
      <form
        className="pf-card form"
        onSubmit={(event) => {
          void addInvite(event);
        }}
      >
        <h2>{t("team.inviteSomeone")}</h2>
        <TextField
          label={t("team.email")}
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Select
          label={t("team.access")}
          value={role}
          onValueChange={(next) => setRole(next as "editor" | "viewer")}
          options={[
            {
              value: "editor",
              label: t("team.editor"),
            },
            { value: "viewer", label: t("team.viewer") },
          ]}
        />
        <fieldset className="team-identity-access">
          <legend>{t("team.identityAccess")}</legend>
          <div className="team-identity-options">
            <button
              type="button"
              className="mt-chip mt-all team-identity-chip"
              aria-pressed={identityIds.length === 0}
              onClick={() => setIdentityIds([])}
            >
              {t("team.allIdentities")}
            </button>
            {identities.map((identity) => {
              const selected = identityIds.includes(identity.id);
              const atLimit = identityIds.length >= 20;
              return (
                <button
                  key={identity.id}
                  type="button"
                  className="mt-chip mt-all team-identity-chip"
                  aria-pressed={selected}
                  disabled={!selected && atLimit}
                  onClick={() =>
                    setIdentityIds((current) =>
                      current.includes(identity.id)
                        ? current.filter((id) => id !== identity.id)
                        : [...current, identity.id],
                    )
                  }
                >
                  {selected && <span aria-hidden="true">✓</span>}
                  {identity.name}
                </button>
              );
            })}
          </div>
          <p className="muted small">{t("team.identityHelp")}</p>
        </fieldset>
        <p>{t("team.mailHelp")}</p>
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone={messageTone}>{message}</Alert>}
        <Button type="submit" disabled={busy || !email.trim()}>
          {busy ? t("team.creating") : t("team.create")}
        </Button>
      </form>
      <section className="pf-card form">
        <h2>{t("team.pending")}</h2>
        {invites === null ? (
          <p>{t("team.loading")}</p>
        ) : invites.length === 0 ? (
          <p>{t("team.empty")}</p>
        ) : (
          <ul>
            {invites.map((invite) => (
              <li key={invite.id} className="row">
                <span>
                  {[
                    invite.email,
                    t(
                      invite.role === "editor"
                        ? "team.editorName"
                        : "team.viewerName",
                    ),
                    invite.identity_ids === null
                      ? t("team.allIdentities")
                      : invite.identity_ids
                          .map(
                            (id) =>
                              identities.find((h) => h.id === id)?.name ??
                              t("team.identity"),
                          )
                          .join(", "),
                    t("team.createdDate", {
                      date: new Date(invite.created_at).toLocaleDateString(),
                    }),
                    invite.email_sent_at
                      ? t("team.emailedDate", {
                          date: new Date(
                            invite.email_sent_at,
                          ).toLocaleDateString(),
                        })
                      : t("team.unsent"),
                  ].join(" · ")}
                </span>
                <Button
                  variant="secondary"
                  disabled={sendingId === invite.id}
                  onClick={() => void sendEmail(invite.id)}
                >
                  {sendingId === invite.id
                    ? t("team.sending")
                    : invite.email_sent_at
                      ? t("team.resend")
                      : t("team.send")}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void revoke(invite.id)}
                >
                  {t("team.cancel")}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
