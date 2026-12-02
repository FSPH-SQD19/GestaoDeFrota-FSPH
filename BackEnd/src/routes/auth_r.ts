import { Router } from "express";
import { revokeSession } from "../service/session_s";
import { issueCsrf, cookieOptions, sessionCookieName } from "../middleware/session_http";
import {
  limitExternalSignup,
  limitLogin,
  limitPasswordChange,
  limitPasswordRecovery,
} from "../middleware/login_limit";
import { loginController } from "../controller/auth_c";
import {
  cadastrarUsuarioExternoController,
  obterMeuPerfilExternoController,
} from "../controller/auth_externo_c";
import {
  alterarSenhaController,
  redefinirSenhaAdminController,
  redefinirSenhaComTokenController,
  solicitarRecuperacaoSenhaController,
} from "../controller/senha_c";
import { authenticate, requireRole, usuarioAutenticado } from "../middleware/http_m";

const router = Router();

router.get("/csrf", issueCsrf);
router.post("/login", limitLogin, loginController);
router.post("/recuperar-senha", limitPasswordRecovery, solicitarRecuperacaoSenhaController);
router.post("/redefinir-senha", limitPasswordRecovery, redefinirSenhaComTokenController);
router.post("/cadastro-externo", limitExternalSignup, cadastrarUsuarioExternoController);
router.get("/externo/me", authenticate, requireRole("EXTERNO"), obterMeuPerfilExternoController);
router.post("/logout", authenticate, async (_req, res) => {
  await revokeSession(usuarioAutenticado(res).sessaoId!);
  res.clearCookie(sessionCookieName(), cookieOptions());
  return res.sendStatus(204);
});
router.get("/sessao", authenticate, (_req, res) => {
  const usuario = usuarioAutenticado(res);
  return res.json({
    usuario: { id: usuario.id, nome: usuario.nome, email: usuario.email, perfis: usuario.perfis },
  });
});

router.get("/perfil", authenticate, (_req, res) => {
  const usuario = usuarioAutenticado(res);
  return res.json({ usuario: { userId: usuario.id, perfis: usuario.perfis } });
});

router.patch("/alterar-senha", authenticate, limitPasswordChange, alterarSenhaController);
router.patch(
  "/usuarios/:id/redefinir-senha",
  authenticate,
  requireRole("ADMIN"),
  redefinirSenhaAdminController,
);

router.get("/admin", authenticate, requireRole("ADMIN"), (_req, res) => {
  return res.json({ mensagem: "Acesso autorizado." });
});

export default router;
