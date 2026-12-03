CREATE TABLE "tokens_recuperacao_senha" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "usuario_id" UUID NOT NULL,
    "token_hash" VARCHAR(64) NOT NULL,
    "expira_em" TIMESTAMP(3) NOT NULL,
    "usado_em" TIMESTAMP(3),
    "criado_em" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "tokens_recuperacao_senha_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "tokens_recuperacao_senha_token_hash_key"
    ON "tokens_recuperacao_senha"("token_hash");

CREATE INDEX "tokens_recuperacao_senha_usuario_id_expira_em_idx"
    ON "tokens_recuperacao_senha"("usuario_id", "expira_em");

ALTER TABLE "tokens_recuperacao_senha"
    ADD CONSTRAINT "tokens_recuperacao_senha_usuario_id_fkey"
    FOREIGN KEY ("usuario_id") REFERENCES "usuarios"("id")
    ON DELETE CASCADE ON UPDATE CASCADE;
