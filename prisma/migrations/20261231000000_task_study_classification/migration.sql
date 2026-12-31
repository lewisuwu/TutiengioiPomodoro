ALTER TABLE "Task"
  ADD COLUMN "subject" TEXT,
  ADD COLUMN "topic" TEXT,
  ADD COLUMN "classificationSource" TEXT NOT NULL DEFAULT 'UNCLASSIFIED',
  ADD COLUMN "classificationConfidence" DOUBLE PRECISION;
