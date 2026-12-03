import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { getWorkerRuntime } from "../config/runtime";
import { HttpError } from "../lib/http_error";
import { prisma } from "../lib/prisma";
import { clearPasswordChangeFailures } from "../middleware/login_limit";
import { registrarAuditoria } from "./auditoria_s";
import * as passwordService from "./password_s";
import { validarNovaSenha } from "./senha_s";

const TEMPO_TOKEN_MS = 30 * 60 * 1000;
const RESPOSTA_PUBLICA =
  "Se o e-mail estiver associado a uma conta ativa, enviaremos instruções para redefinir sua senha.";

function configRecuperacao() {
  const runtime = getWorkerRuntime();
  return {
    apiKey: runtime?.resendApiKey || process.env.RESEND_API_KEY,
    from: runtime?.passwordResetFrom || process.env.PASSWORD_RESET_FROM,
    frontendUrl: runtime?.frontendUrl || process.env.FRONTEND_URL || "http://localhost:5173",
  };
}

function validarConfigRecuperacao() {
  const runtime = getWorkerRuntime();
  const { apiKey, from, frontendUrl } = configRecuperacao();
  const emProducao = Boolean(runtime) || process.env.NODE_ENV === "production";
  let origem: URL;
  try {
    origem = new URL(frontendUrl);
  } catch {
    throw new HttpError(503, "A recuperação de senha está indisponível.");
  }
  if (!apiKey || !from || (emProducao && origem.protocol !== "https:")) {
    throw new HttpError(503, "A recuperação de senha está indisponível.");
  }
}

async function enviarLinkRecuperacao(email: string, token: string) {
  const emProducao = Boolean(getWorkerRuntime()) || process.env.NODE_ENV === "production";
  const { apiKey, from, frontendUrl } = configRecuperacao();
  if (!apiKey || !from) throw new HttpError(503, "A recuperação de senha está indisponível.");

  let origem: URL;
  try {
    origem = new URL(frontendUrl);
  } catch {
    throw new HttpError(503, "A recuperação de senha está indisponível.");
  }
  if (emProducao && origem.protocol !== "https:") {
    throw new HttpError(503, "A recuperação de senha está indisponível.");
  }

  const link = new URL("/", origem);
  link.searchParams.set("resetToken", token);
  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [email],
      subject: "Redefinição de senha · ROTA FSPH",
      text: `Recebemos uma solicitação para redefinir sua senha do ROTA FSPH. Acesse o link em até 30 minutos: ${link.toString()}\n\nSe você não solicitou a redefinição, ignore esta mensagem.`,
      html: `<p>Recebemos uma solicitação para redefinir sua senha do ROTA FSPH.</p><p><a href="${link.toString()}">Criar uma nova senha</a></p><p>O link expira em 30 minutos. Se você não solicitou a redefinição, ignore esta mensagem.</p>`,
    }),
  });
  if (!resposta.ok) throw new Error(`Provedor de e-mail respondeu ${resposta.status}.`);
}

export async function solicitarRecuperacaoSenha(emailRecebido: unknown): Promise<void> {
  const parse = z.string().trim().email().max(150).safeParse(emailRecebido);
  if (!parse.success)
    throw new HttpError(400, "Informe um e-mail válido.", [
      { campo: "email", mensagem: "Informe um e-mail válido." },
    ]);

  const email = parse.data.toLowerCase();
  validarConfigRecuperacao();

  const tarefa = processarSolicitacaoRecuperacao(email);
  const agendar = getWorkerRuntime()?.waitUntil;
  if (agendar) {
    agendar(tarefa);
  } else {
    void tarefa.catch((erro) => {
      console.error("Não foi possível processar a recuperação de senha.", erro);
    });
  }
}

async function processarSolicitacaoRecuperacao(email: string): Promise<void> {
  let tokenHash: string | undefined;
  try {
    const usuario = await prisma.usuario.findUnique({
      where: { email },
      select: { id: true, email: true, ativo: true },
    });
    if (!usuario?.ativo) return;

    const token = randomBytes(32).toString("base64url");
    tokenHash = createHash("sha256").update(token).digest("hex");
    await prisma.tokenRecuperacaoSenha.deleteMany({ where: { usuarioId: usuario.id } });
    await prisma.tokenRecuperacaoSenha.create({
      data: {
        usuarioId: usuario.id,
        tokenHash,
        expiraEm: new Date(Date.now() + TEMPO_TOKEN_MS),
      },
    });

    await enviarLinkRecuperacao(usuario.email, token);
  } catch (erro) {
    if (tokenHash) {
      try {
        await prisma.tokenRecuperacaoSenha.deleteMany({ where: { tokenHash } });
      } catch (erroAoLimpar) {
        console.error("Não foi possível invalidar o token de recuperação.", erroAoLimpar);
      }
    }
    console.error("Não foi possível processar a recuperação de senha.", erro);
  }
}

export async function redefinirSenhaComToken(tokenRecebido: unknown, novaSenhaRecebida: unknown) {
  if (typeof tokenRecebido !== "string" || !/^[A-Za-z0-9_-]{40,60}$/.test(tokenRecebido)) {
    throw new HttpError(400, "O link de redefinição é inválido ou expirou.");
  }
  const novaSenha = validarNovaSenha(novaSenhaRecebida);
  const tokenHash = createHash("sha256").update(tokenRecebido).digest("hex");
  const agora = new Date();

  const atualizado = await prisma.$transaction(async (tx) => {
    const registro = await tx.tokenRecuperacaoSenha.findUnique({
      where: { tokenHash },
      select: { id: true, usuarioId: true, expiraEm: true, usadoEm: true },
    });
    if (!registro || registro.usadoEm || registro.expiraEm <= agora) return null;

    const consumido = await tx.tokenRecuperacaoSenha.updateMany({
      where: { id: registro.id, usadoEm: null, expiraEm: { gt: agora } },
      data: { usadoEm: agora },
    });
    if (consumido.count !== 1) return null;

    const novoHash = await passwordService.hashPassword(novaSenha);
    await tx.usuario.update({ where: { id: registro.usuarioId }, data: { senhaHash: novoHash } });
    await tx.authSessao.deleteMany({ where: { usuarioId: registro.usuarioId } });
    await tx.tokenRecuperacaoSenha.deleteMany({
      where: { usuarioId: registro.usuarioId, id: { not: registro.id } },
    });
    return registro.usuarioId;
  });

  if (!atualizado) throw new HttpError(400, "O link de redefinição é inválido ou expirou.");
  await clearPasswordChangeFailures(atualizado);
  try {
    await registrarAuditoria({
      usuarioId: atualizado,
      acao: "RECUPERAR_SENHA",
      tabelaAfetada: "usuarios",
      registroId: atualizado,
      dadosNovos: { origem: "LINK_EMAIL" },
    });
  } catch (erro) {
    console.error("Falha ao registrar auditoria da recuperação de senha.", erro);
  }
}

export { RESPOSTA_PUBLICA };
