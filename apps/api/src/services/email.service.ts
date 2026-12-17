import { Resend } from "resend";
import type { AdminMailEvent } from "@animeshadow/shared";
import { GmailMailer, type GmailCredentials } from "./gmail-mailer.js";
import {
  passwordResetEmailHtml,
  passwordResetEmailText,
  verificationEmailHtml,
  verificationEmailText,
} from "../lib/email-templates.js";
import { emailsSentTotal } from "../lib/metrics.js";

interface EmailLogger {
  warn: (obj: unknown, msg?: string) => void;
  info: (obj: unknown, msg?: string) => void;
}

export interface EmailServiceDeps {
  apiKey?: string | undefined;
  gmail?: GmailCredentials | undefined;
  record: (event: Pick<AdminMailEvent, "recipient" | "kind" | "status">) => Promise<unknown>;
  logCodes?: boolean | undefined;
  from: string;
  /** Public web origin (no trailing slash) for the one-click links. */
  appUrl: string;
  logger: EmailLogger;
}

/**
 * Thin wrapper over Resend. With no API key configured (the common case for
 * a fresh local checkout — see .env.example), every "send" instead logs the
 * code and link straight to the console: signup and password reset keep
 * working end-to-end with zero setup.
 */
export class EmailService {
  private readonly client: Resend | null;
  private readonly gmail?: GmailMailer;
  private readonly logCodes: boolean;
  private readonly record: EmailServiceDeps["record"];
  private readonly from: string;
  private readonly appUrl: string;
  private readonly logger: EmailLogger;

  constructor(deps: EmailServiceDeps) {
    if (deps.gmail) this.gmail = new GmailMailer(deps.gmail);
    this.logCodes = deps.logCodes ?? false;
    this.client = deps.apiKey ? new Resend(deps.apiKey) : null;
    this.from = deps.from;
    this.record = deps.record;
    this.appUrl = deps.appUrl;
    this.logger = deps.logger;
    this.warnIfUndeliverable();
  }

  /**
   * Says at boot, once, when the configuration cannot actually deliver to a
   * real user — rather than letting every send fail one at a time into a
   * warning nobody reads.
   *
   * The second case is the one that bites in production: Resend's shared
   * `onboarding@resend.dev` sender is not merely "low deliverability", it is
   * restricted to the address that owns the Resend account. Mail to anyone
   * else is refused outright, so signup verification silently never arrives
   * for every real visitor while working perfectly for whoever set it up.
   */
  private warnIfUndeliverable(): void {
    if (this.gmail) return;
    if (!this.client) {
      this.logger.warn(
        {},
        this.logCodes ? "Email delivery disabled. Development codes will be logged." : "Email delivery disabled. Configure Gmail OAuth or Resend.",
      );
      return;
    }
    if (/@resend\.dev>?\s*$/i.test(this.from)) {
      this.logger.warn(
        { from: this.from },
        "EMAIL_FROM uses Resend's shared onboarding sender, which can only deliver to the Resend account owner's own address — every other recipient will be refused. Verify a domain in Resend and set EMAIL_FROM to an address on it.",
      );
    }
  }

  /** `displayName` null: a signup, where the name is whatever the sender
   *  typed and the inbox may not be theirs — the mail greets nobody by it. */
  async sendVerificationCode(to: string, displayName: string | null, code: string): Promise<void> {
    emailsSentTotal.inc({ kind: "verification" });
    const content = { displayName, code, actionUrl: this.link("/verify-email", to, code) };
    await this.send({
      to,
      subject: `${code} — код подтверждения AnimeShadow`,
      html: verificationEmailHtml(content),
      text: verificationEmailText(content),
      kind: displayName === null ? "SIGNUP" : "VERIFY_EMAIL",
      code,
      actionUrl: content.actionUrl,
    });
  }

  async sendPasswordResetCode(to: string, displayName: string, code: string): Promise<void> {
    emailsSentTotal.inc({ kind: "password_reset" });
    const content = { displayName, code, actionUrl: this.link("/reset-password", to, code) };
    await this.send({
      to,
      subject: `${code} — сброс пароля AnimeShadow`,
      html: passwordResetEmailHtml(content),
      text: passwordResetEmailText(content),
      kind: "RECOVERY",
      code,
      actionUrl: content.actionUrl,
    });
  }

  /** After the '#': a fragment never reaches a server or the analytics
   *  scripts that report the page address (see web lib/link-params). */
  private link(path: string, email: string, code: string): string {
    return `${this.appUrl}${path}#${new URLSearchParams({ email, code }).toString()}`;
  }

  private async send(opts: {
    to: string;
    subject: string;
    html: string;
    text: string;
    kind: AdminMailEvent["kind"];
    code: string;
    actionUrl: string;
  }): Promise<void> {
    let status: AdminMailEvent["status"] = "FAILED";
    try {
      if (this.gmail) {
        await this.gmail.send(opts);
        status = "SENT";
      } else if (this.client) {
        const { error } = await this.client.emails.send({
          from: this.from,
          to: opts.to,
          subject: opts.subject,
          html: opts.html,
          text: opts.text,
        });
        if (error) this.logger.warn({ type: error.name }, "Resend rejected an email");
        else status = "SENT";
      } else {
        status = "DISABLED";
        if (this.logCodes) this.logger.info({ to: opts.to, code: opts.code, link: opts.actionUrl }, "Development email code");
      }
    } catch (error) {
      this.logger.warn({ message: error instanceof Error ? error.message : "unknown error" }, "Email provider failed");
    } finally {
      try {
        await this.record({ recipient: opts.to, kind: opts.kind, status });
      } catch {
        this.logger.warn({}, "Email audit write failed");
      }
    }
  }
}
