import { randomUUID } from "node:crypto";

export interface GmailCredentials {
  address: string;
  clientId: string;
  clientSecret: string;
  refreshToken: string;
}

interface Message {
  to: string;
  subject: string;
  text: string;
  html: string;
}

function encodeBody(body: string): string {
  return Buffer.from(body, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") ?? "";
}

export class GmailMailer {
  private token?: { value: string; expiresAt: number };
  private refreshing?: Promise<string>;

  constructor(private readonly credentials: GmailCredentials) {}

  private async refresh(): Promise<string> {
    const { clientId, clientSecret, refreshToken } = this.credentials;
    const response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) throw new Error(`Google OAuth returned HTTP ${response.status}`);
    const data = await response.json() as { access_token?: string; expires_in?: number };
    if (!data.access_token) throw new Error("Google OAuth did not return an access token");
    this.token = { value: data.access_token, expiresAt: Date.now() + (data.expires_in ?? 0) * 1000 };
    return data.access_token;
  }

  private accessToken(): Promise<string> {
    if (this.token && this.token.expiresAt > Date.now() + 60_000) return Promise.resolve(this.token.value);
    this.refreshing ??= this.refresh().finally(() => { delete this.refreshing; });
    return this.refreshing;
  }

  async send(message: Message): Promise<void> {
    if (/[\r\n]/.test(message.to)) throw new Error("Invalid recipient");
    const boundary = randomUUID();
    const mime = [
      `From: AnimeShadow <${this.credentials.address}>`,
      `To: ${message.to}`,
      `Subject: =?UTF-8?B?${Buffer.from(message.subject, "utf8").toString("base64")}?=`,
      "MIME-Version: 1.0",
      `Content-Type: multipart/alternative; boundary="${boundary}"`,
      "",
      `--${boundary}`,
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodeBody(message.text),
      `--${boundary}`,
      "Content-Type: text/html; charset=UTF-8",
      "Content-Transfer-Encoding: base64",
      "",
      encodeBody(message.html),
      `--${boundary}--`,
      "",
    ].join("\r\n");
    const body = JSON.stringify({ raw: Buffer.from(mime).toString("base64url") });
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await this.accessToken();
      const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(15_000),
      });
      if (response.ok) return;
      await response.body?.cancel();
      if (response.status !== 401 || attempt !== 0) {
        throw new Error(`Gmail API returned HTTP ${response.status}`);
      }
      if (this.token?.value === token) delete this.token;
    }
  }
}
