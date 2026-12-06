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
import { api, type Hat, type Me, type WorkspaceInvite } from "./api.ts";

export function TeamPage({ me }: { me: Me }) {
  const workspaces = me.workspaces.filter((w) => w.role === "owner");
  const [workspaceId, setWorkspaceId] = useState(workspaces[0]?.id ?? "");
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
  useEffect(load, [load]);
  useEffect(() => {
    setIdentityIds([]);
    api.hats(workspaceId).then(setIdentities, () => setIdentities([]));
  }, [workspaceId]);

  if (workspaces.length === 0) {
    return (
      <EmptyState
        title="Owner access needed"
        description="Only a workspace owner can invite people."
      />
    );
  }

  async function addInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
          ? `Invitation emailed to ${result.invite.email}. They can use the link and sign in with this verified email to join.`
          : `Invitation saved for ${result.invite.email}, but no email was sent. Configure the mail settings, then choose Send email below.`,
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
      setMessage(`Invitation emailed to ${result.invite.email}.`);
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
      await api.revokeInvite(inviteId);
      setMessageTone("success");
      setMessage("Invitation cancelled.");
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <>
      <PageHeader
        title="Team"
        description="Invite people to share this workspace. Owners can invite editors or viewers."
      />
      {workspaces.length > 1 && (
        <Select
          label="Workspace"
          value={workspaceId}
          onValueChange={setWorkspaceId}
          options={workspaces.map((w) => ({ value: w.id, label: w.name }))}
        />
      )}
      <form
        className="pf-card form"
        onSubmit={(event) => {
          void addInvite(event);
        }}
      >
        <h2>Invite someone</h2>
        <TextField
          label="Email address"
          type="email"
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Select
          label="Access"
          value={role}
          onValueChange={(next) => setRole(next as "editor" | "viewer")}
          options={[
            {
              value: "editor",
              label: "Editor: can add and change shared work",
            },
            { value: "viewer", label: "Viewer: can read shared work" },
          ]}
        />
        <fieldset className="team-identity-access">
          <legend>Identity access</legend>
          <div className="team-identity-options">
            <button
              type="button"
              className="mt-chip mt-all team-identity-chip"
              aria-pressed={identityIds.length === 0}
              onClick={() => setIdentityIds([])}
            >
              All identities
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
          <p className="muted small">
            Choose one or more identities, or keep All identities selected.
          </p>
        </fieldset>
        <p>
          Invitation emails send when the server's Resend key and verified
          sender are configured.
        </p>
        {error && <Alert tone="error">{error}</Alert>}
        {message && <Alert tone={messageTone}>{message}</Alert>}
        <Button type="submit" disabled={busy || !email.trim()}>
          {busy ? "Creating…" : "Create invitation"}
        </Button>
      </form>
      <section className="pf-card form">
        <h2>Pending invitations</h2>
        {invites === null ? (
          <p>Loading…</p>
        ) : invites.length === 0 ? (
          <p>No pending invitations.</p>
        ) : (
          <ul>
            {invites.map((invite) => (
              <li key={invite.id} className="row">
                <span>
                  {invite.email} · {invite.role} · {invite.identity_ids === null ? "all identities" : invite.identity_ids.map((id) => identities.find((h) => h.id === id)?.name ?? "identity").join(", ")} · created{" "}
                  {new Date(invite.created_at).toLocaleDateString()} ·{" "}
                  {invite.email_sent_at
                    ? `emailed ${new Date(invite.email_sent_at).toLocaleDateString()}`
                    : "email not sent"}
                </span>
                <Button
                  variant="secondary"
                  disabled={sendingId === invite.id}
                  onClick={() => void sendEmail(invite.id)}
                >
                  {sendingId === invite.id
                    ? "Sending…"
                    : invite.email_sent_at
                      ? "Send again"
                      : "Send email"}
                </Button>
                <Button
                  variant="secondary"
                  onClick={() => void revoke(invite.id)}
                >
                  Cancel
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
