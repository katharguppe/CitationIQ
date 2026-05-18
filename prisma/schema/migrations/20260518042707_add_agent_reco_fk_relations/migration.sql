-- AddForeignKey
ALTER TABLE "agent_reco_results" ADD CONSTRAINT "agent_reco_results_iteration_id_fkey" FOREIGN KEY ("iteration_id") REFERENCES "prompt_iterations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_reco_results" ADD CONSTRAINT "agent_reco_results_prompt_id_fkey" FOREIGN KEY ("prompt_id") REFERENCES "prompts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
