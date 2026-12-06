import { describe, expect, it, vi } from "vitest";
import {
  inviteEmailSenderFromEnv,
  InviteEmailError,
  type InviteEmail,
} from "./invite-email.ts";

const message: InviteEmail = {
  to: "person@example.com",
  workspaceName: "<Project & People>",
  role: "editor",
  signInUrl: "https://brain.example/sign-in",
  idempotencyKey: "invite-1:created-once",
};

describe("Resend invitation email", () => {
  it("does not enable email when either setting is missing", () => {
    expect(
      inviteEmailSenderFromEnv({ RESEND_API_KEY: "re_key" }),
    ).toBeUndefined();
    expect(
      inviteEmailSenderFromEnv({ INVITE_FROM_EMAIL: "team@example.com" }),
    ).toBeUndefined();
  });

  it("sends a text and escaped HTML invitation with the configured sender", async () => {
    let request: { input: RequestInfo | URL; init?: RequestInit } | undefined;
    const fetcher = vi.fn<typeof fetch>();
    fetcher.mockImplementation((input, init) => {
      request = { input, init };
      return Promise.resolve(new Response("{}", { status: 200 }));
    });
    const send = inviteEmailSenderFromEnv(
      { RESEND_API_KEY: "re_secret", INVITE_FROM_EMAIL: "team@example.com" },
      fetcher,
    );
    await send!(message);
    expect(request?.input).toBe("https://api.resend.com/emails");
    expect(request?.init?.headers).toMatchObject({
      authorization: "Bearer re_secret",
      "Idempotency-Key": message.idempotencyKey,
    });
    const body = request?.init?.body;
    if (typeof body !== "string")
      throw new Error("Expected a JSON email body.");
    const payload = JSON.parse(body);
    expect(payload).toMatchObject({
      from: "team@example.com",
      to: [message.to],
      html: expect.stringContaining("&lt;Project &amp; People&gt;"),
      text: expect.stringContaining(message.signInUrl),
    });
    expect(payload.html).not.toContain("<Project & People>");
    expect(payload.text).toContain("accept the invitation to join");
  });

  it("returns a safe error for provider rejection and network failure", async () => {
    const rejectedFetch = vi.fn<typeof fetch>();
    rejectedFetch.mockResolvedValue(
      new Response("private provider detail", { status: 403 }),
    );
    const rejected = inviteEmailSenderFromEnv(
      { RESEND_API_KEY: "re_secret", INVITE_FROM_EMAIL: "team@example.com" },
      rejectedFetch,
    );
    await expect(rejected!(message)).rejects.toMatchObject({
      code: "provider_rejected",
      message: "provider_rejected",
    });

    const offlineFetch = vi.fn<typeof fetch>();
    offlineFetch.mockRejectedValue(new Error("private network detail"));
    const offline = inviteEmailSenderFromEnv(
      { RESEND_API_KEY: "re_secret", INVITE_FROM_EMAIL: "team@example.com" },
      offlineFetch,
    );
    await expect(offline!(message)).rejects.toBeInstanceOf(InviteEmailError);
    await expect(offline!(message)).rejects.toMatchObject({
      code: "network_error",
    });
  });
});
