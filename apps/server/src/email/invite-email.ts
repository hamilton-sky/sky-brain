// Transactional workspace invitation mail. The server stores the invite before calling this.
export interface InviteEmail {
  to: string;
  workspaceName: string;
  role: "editor" | "viewer";
  identityNames?: string[] | null;
  signInUrl: string;
  idempotencyKey: string;
}

export type InviteEmailSender = (message: InviteEmail) => Promise<void>;

export class InviteEmailError extends Error {
  constructor(readonly code: "provider_rejected" | "network_error") {
    super(code);
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    const codes: Record<string, string> = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return codes[char]!;
  });
}

/** `undefined` means the deployment has not configured both required mail settings. */
export function inviteEmailSenderFromEnv(
  env: Record<string, string | undefined>,
  fetcher: typeof fetch = fetch,
): InviteEmailSender | undefined {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.INVITE_FROM_EMAIL?.trim();
  if (!apiKey || !from) return undefined;

  return async (message) => {
    const subject = "You’re invited to Sky-Brain";
    const scope = message.identityNames
      ? `Access is limited to: ${message.identityNames.join(", ")}.`
      : "The invitation gives access to the whole workspace.";
    const text = [
      `You were invited to join ${message.workspaceName} as a ${message.role}.`,
      scope,
      "",
      `To join, sign in with this email address: ${message.to}`,
      message.signInUrl,
      "If you are already signed in to Sky-Brain, sign out first, then sign in with this email.",
      "",
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n");
    const html = [
      `<p>You were invited to join <strong>${escapeHtml(message.workspaceName)}</strong> as a ${message.role}.</p>`,
      `<p>${escapeHtml(scope)}</p>`,
      `<p>To join, sign in with this email address: <strong>${escapeHtml(message.to)}</strong>.</p>`,
      `<p><a href="${escapeHtml(message.signInUrl)}">Sign in to Sky-Brain</a></p>`,
      "<p>If you are already signed in to Sky-Brain, sign out first, then sign in with this email.</p>",
      "<p>If you were not expecting this invitation, you can ignore this email.</p>",
    ].join("\n");
    let response: Response;
    try {
      response = await fetcher("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          authorization: `Bearer ${apiKey}`,
          "content-type": "application/json",
          "Idempotency-Key": message.idempotencyKey,
        },
        body: JSON.stringify({ from, to: [message.to], subject, text, html }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch {
      throw new InviteEmailError("network_error");
    }
    if (!response.ok) throw new InviteEmailError("provider_rejected");
  };
}
