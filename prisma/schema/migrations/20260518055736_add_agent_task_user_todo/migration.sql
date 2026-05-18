-- CreateTable
CREATE TABLE "agent_tasks" (
    "id" TEXT NOT NULL,
    "iteration_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_todos" (
    "id" TEXT NOT NULL,
    "iteration_id" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "priority" INTEGER NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "action_text" TEXT NOT NULL,
    "platform" TEXT,
    "sample_content" TEXT,
    "is_done" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_todos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "agent_tasks_iteration_id_idx" ON "agent_tasks"("iteration_id");

-- CreateIndex
CREATE INDEX "user_todos_iteration_id_idx" ON "user_todos"("iteration_id");

-- CreateIndex
CREATE INDEX "user_todos_client_id_idx" ON "user_todos"("client_id");

-- AddForeignKey
ALTER TABLE "agent_tasks" ADD CONSTRAINT "agent_tasks_iteration_id_fkey" FOREIGN KEY ("iteration_id") REFERENCES "prompt_iterations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_todos" ADD CONSTRAINT "user_todos_iteration_id_fkey" FOREIGN KEY ("iteration_id") REFERENCES "prompt_iterations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_todos" ADD CONSTRAINT "user_todos_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
