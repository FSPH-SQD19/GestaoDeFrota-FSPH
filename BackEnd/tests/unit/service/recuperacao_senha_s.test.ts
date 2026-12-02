import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const transactionClient = {
    tokenRecuperacaoSenha: {
      findUnique: vi.fn(),
      updateMany: vi.fn(),
      deleteMany: vi.fn(),
    },
    usuario: { update: vi.fn() },
    authSessao: { deleteMany: vi.fn() },
  };
  return {
    transactionClient,
    userFindUnique: vi.fn(),
    tokenCreate: vi.fn(),
    tokenDeleteMany: vi.fn(),
    hashPassword: vi.fn(),
    audit: vi.fn(),
    clearFailures: vi.fn(),
    send: vi.fn(),
    transaction: vi.fn((callback: (tx: typeof transactionClient) => Promise<unknown>) =>
      callback(transactionClient),
    ),
  };
});

vi.mock("../../../src/lib/prisma", () => ({
  prisma: {
    usuario: { findUnique: mocks.userFindUnique },
    tokenRecuperacaoSenha: {
      create: mocks.tokenCreate,
      deleteMany: mocks.tokenDeleteMany,
    },
    $transaction: mocks.transaction,
  },
}));
vi.mock("../../../src/service/password_s", () => ({ hashPassword: mocks.hashPassword }));
vi.mock("../../../src/service/auditoria_s", () => ({ registrarAuditoria: mocks.audit }));
vi.mock("../../../src/middleware/login_limit", () => ({
  clearPasswordChangeFailures: mocks.clearFailures,
}));

import {
  redefinirSenhaComToken,
  solicitarRecuperacaoSenha,
} from "../../../src/service/recuperacao_senha_s";

const token = "A".repeat(43);
const usuario = {
  id: "00000000-0000-4000-8000-000000000001",
  email: "pessoa@example.test",
  ativo: true,
};

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("RESEND_API_KEY", "re_test_synthetic");
  vi.stubEnv("PASSWORD_RESET_FROM", "ROTA Testes <no-reply@example.test>");
  vi.stubEnv("FRONTEND_URL", "http://localhost:5173");
  vi.stubGlobal("fetch", mocks.send);

  mocks.transaction.mockImplementation((callback) => callback(mocks.transactionClient));
  mocks.userFindUnique.mockResolvedValue(usuario);
  mocks.tokenCreate.mockResolvedValue({});
  mocks.tokenDeleteMany.mockResolvedValue({ count: 1 });
  mocks.transactionClient.tokenRecuperacaoSenha.findUnique.mockResolvedValue({
    id: "token-id",
    usuarioId: usuario.id,
    expiraEm: new Date(Date.now() + 60_000),
    usadoEm: null,
  });
  mocks.transactionClient.tokenRecuperacaoSenha.updateMany.mockResolvedValue({ count: 1 });
  mocks.transactionClient.tokenRecuperacaoSenha.deleteMany.mockResolvedValue({ count: 0 });
  mocks.transactionClient.usuario.update.mockResolvedValue({});
  mocks.transactionClient.authSessao.deleteMany.mockResolvedValue({ count: 2 });
  mocks.hashPassword.mockResolvedValue("hash-sintetico-nova-senha");
  mocks.audit.mockResolvedValue({});
  mocks.clearFailures.mockResolvedValue(undefined);
  mocks.send.mockResolvedValue(new Response(null, { status: 200 }));
});

describe("recuperação de senha", () => {
  it("guarda somente o hash do token e envia link com resposta genérica", async () => {
    await solicitarRecuperacaoSenha(usuario.email);

    await vi.waitFor(() => expect(mocks.send).toHaveBeenCalledOnce());
    expect(mocks.tokenCreate).toHaveBeenCalledOnce();
    const registro = mocks.tokenCreate.mock.calls[0][0].data;
    expect(registro.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(registro.tokenHash).not.toBe(token);
    expect(registro.expiraEm.getTime()).toBeGreaterThan(Date.now());

    const [url, options] = mocks.send.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    const email = JSON.parse(options.body);
    const link = new URL(email.text.match(/https?:\/\/[^\s]+/)?.[0] ?? "");
    expect(link.origin).toBe("http://localhost:5173");
    expect(link.searchParams.get("resetToken")).toBeTruthy();
  });

  it("não revela nem envia e-mail quando a conta não existe", async () => {
    mocks.userFindUnique.mockResolvedValue(null);

    await expect(solicitarRecuperacaoSenha(usuario.email)).resolves.toBeUndefined();
    await vi.waitFor(() => expect(mocks.userFindUnique).toHaveBeenCalledOnce());
    expect(mocks.tokenCreate).not.toHaveBeenCalled();
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("usa o token uma vez, troca o hash e revoga sessões", async () => {
    mocks.transactionClient.tokenRecuperacaoSenha.findUnique.mockResolvedValue({
      id: "token-id",
      usuarioId: usuario.id,
      expiraEm: new Date(Date.now() + 60_000),
      usadoEm: null,
    });

    await expect(redefinirSenhaComToken(token, "senha-nova-segura")).resolves.toBeUndefined();

    expect(mocks.transactionClient.tokenRecuperacaoSenha.findUnique).toHaveBeenCalledWith({
      where: { tokenHash: createHash("sha256").update(token).digest("hex") },
      select: { id: true, usuarioId: true, expiraEm: true, usadoEm: true },
    });
    expect(mocks.transactionClient.tokenRecuperacaoSenha.updateMany).toHaveBeenCalledOnce();
    expect(mocks.transactionClient.usuario.update).toHaveBeenCalledWith({
      where: { id: usuario.id },
      data: { senhaHash: "hash-sintetico-nova-senha" },
    });
    expect(mocks.transactionClient.authSessao.deleteMany).toHaveBeenCalledWith({
      where: { usuarioId: usuario.id },
    });
  });

  it("recusa token expirado sem alterar a conta", async () => {
    mocks.transactionClient.tokenRecuperacaoSenha.findUnique.mockResolvedValue({
      id: "token-id",
      usuarioId: usuario.id,
      expiraEm: new Date(Date.now() - 1_000),
      usadoEm: null,
    });

    await expect(redefinirSenhaComToken(token, "senha-nova-segura")).rejects.toThrow(
      "O link de redefinição é inválido ou expirou.",
    );
    expect(mocks.transactionClient.usuario.update).not.toHaveBeenCalled();
    expect(mocks.transactionClient.authSessao.deleteMany).not.toHaveBeenCalled();
  });
});
