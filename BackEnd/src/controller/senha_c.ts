import type { Request, Response } from "express";
import { usuarioAutenticado } from "../middleware/http_m";
import { alterarMinhaSenha, redefinirSenhaPorAdmin } from "../service/senha_s";
import {
  redefinirSenhaComToken,
  RESPOSTA_PUBLICA,
  solicitarRecuperacaoSenha,
} from "../service/recuperacao_senha_s";

export async function solicitarRecuperacaoSenhaController(req: Request, res: Response) {
  await solicitarRecuperacaoSenha(req.body?.email);
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ mensagem: RESPOSTA_PUBLICA });
}

export async function redefinirSenhaComTokenController(req: Request, res: Response) {
  const { token, novaSenha } = req.body ?? {};
  await redefinirSenhaComToken(token, novaSenha);
  res.setHeader("Cache-Control", "no-store");
  return res
    .status(200)
    .json({ mensagem: "Senha redefinida com sucesso. Faça login com a nova senha." });
}

export async function alterarSenhaController(req: Request, res: Response) {
  const usuario = usuarioAutenticado(res);
  const { senhaAtual, novaSenha } = req.body ?? {};
  await alterarMinhaSenha({
    usuarioId: usuario.id,
    sessaoId: usuario.sessaoId,
    senhaAtual,
    novaSenha,
  });
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ mensagem: "Senha alterada com sucesso." });
}

export async function redefinirSenhaAdminController(req: Request, res: Response) {
  const admin = usuarioAutenticado(res);
  const usuarioAlvoId = String(req.params.id ?? "");
  const { novaSenha } = req.body ?? {};
  await redefinirSenhaPorAdmin({
    adminId: admin.id,
    sessaoAdminId: admin.sessaoId,
    usuarioAlvoId,
    novaSenha,
  });
  res.setHeader("Cache-Control", "no-store");
  return res.status(200).json({ mensagem: "Senha redefinida com sucesso." });
}
