-- CreateTable
CREATE TABLE "agent_reco_results" (
    "id" TEXT NOT NULL,
    "iteration_id" TEXT NOT NULL,
    "prompt_id" TEXT NOT NULL,
    "competitors_found" JSONB NOT NULL,
    "why_they_rank" JSONB NOT NULL,
    "why_we_are_low" JSONB NOT NULL,
    "recommendations" JSONB NOT NULL,
    "sentiment_summary" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_reco_results_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_reco_results_iteration_id_idx" ON "agent_reco_results"("iteration_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_reco_results_iteration_id_prompt_id_key" ON "agent_reco_results"("iteration_id", "prompt_id");
