CREATE TYPE "MailEventKind" AS ENUM ('SIGNUP', 'RECOVERY', 'VERIFY_EMAIL');
CREATE TYPE "MailEventStatus" AS ENUM ('SENT', 'FAILED', 'DISABLED');

CREATE TABLE "MailEvent" (
    "id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "kind" "MailEventKind" NOT NULL,
    "status" "MailEventStatus" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "MailEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MailEvent_createdAt_idx" ON "MailEvent"("createdAt");
