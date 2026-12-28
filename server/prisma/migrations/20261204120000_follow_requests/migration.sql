CREATE TABLE "follow_requests" (
  "deId" TEXT NOT NULL,
  "paraId" TEXT NOT NULL,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "follow_requests_pkey" PRIMARY KEY ("deId", "paraId"),
  CONSTRAINT "follow_requests_deId_fkey" FOREIGN KEY ("deId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "follow_requests_paraId_fkey" FOREIGN KEY ("paraId") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "follow_requests_paraId_criadoEm_idx" ON "follow_requests"("paraId", "criadoEm");
