import React, { useState } from "react";
import { ArrowLeft, CheckCircle2, KeyRound, Mail, ShieldAlert } from "lucide-react";
import { Button, Input } from "../../components/common";
import { api } from "../../services/api";
import rotaSymbol from "../../assets/branding/rota/rota-symbol-color.svg";

interface ForgotPasswordPageProps {
  onBackToLogin: () => void;
  token?: string | null;
}

const mensagemErro = (erro: unknown, alternativa: string) => {
  if (typeof erro === "object" && erro !== null && "response" in erro) {
    const resposta = (erro as { response?: { data?: { message?: unknown } } }).response;
    if (typeof resposta?.data?.message === "string") return resposta.data.message;
  }
  return alternativa;
};

export const ForgotPasswordPage: React.FC<ForgotPasswordPageProps> = ({ onBackToLogin, token }) => {
  const [email, setEmail] = useState("");
  const [solicitacaoEnviada, setSolicitacaoEnviada] = useState(false);
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmacao, setConfirmacao] = useState("");
  const [redefinida, setRedefinida] = useState(false);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(false);

  const solicitarLink = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErro("");
    setCarregando(true);
    try {
      await api.post("/api/v1/auth/recuperar-senha", { email });
      setSolicitacaoEnviada(true);
    } catch (falha) {
      setErro(mensagemErro(falha, "Não foi possível solicitar a recuperação. Tente novamente."));
    } finally {
      setCarregando(false);
    }
  };

  const salvarNovaSenha = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErro("");
    if (novaSenha.length < 8) {
      setErro("A senha deve possuir pelo menos 8 caracteres.");
      return;
    }
    if (novaSenha !== confirmacao) {
      setErro("As senhas não coincidem.");
      return;
    }
    if (!token) {
      setErro("O link de redefinição é inválido ou expirou.");
      return;
    }
    setCarregando(true);
    try {
      await api.post("/api/v1/auth/redefinir-senha", { token, novaSenha });
      setRedefinida(true);
      window.history.replaceState({}, "", window.location.pathname);
    } catch (falha) {
      setErro(mensagemErro(falha, "O link de redefinição é inválido ou expirou."));
    } finally {
      setCarregando(false);
    }
  };

  const modoRedefinir = Boolean(token);
  const concluido = modoRedefinir ? redefinida : solicitacaoEnviada;

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-[#F6F7F9] p-6 font-sans">
      <div className="flex w-full max-w-[400px] flex-col rounded-xl border border-slate-200 bg-white p-7 text-left shadow-xs sm:p-9">
        <div className="mb-5 flex items-center gap-3 border-b border-slate-200 pb-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 p-2">
            <img src={rotaSymbol} alt="Rota FSPH" className="h-full w-full object-contain" />
          </div>
          <div>
            <span className="text-sm font-bold text-slate-900">ROTA · FSPH</span>
            <span className="block text-xs text-slate-500">Gestão de Frota e SVO</span>
          </div>
        </div>

        <h1 className="mb-2 text-lg font-bold tracking-tight text-slate-900">
          {modoRedefinir ? "Criar nova senha" : "Recuperação de senha"}
        </h1>

        {concluido ? (
          <div
            role="status"
            className="mb-6 flex items-start gap-2 text-sm leading-relaxed text-slate-600"
          >
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            <p>
              {modoRedefinir
                ? "Senha redefinida com sucesso. Agora você pode acessar o sistema com sua nova senha."
                : "Se o e-mail estiver associado a uma conta ativa, enviaremos instruções para redefinir sua senha."}
            </p>
          </div>
        ) : (
          <>
            <p className="mb-6 text-sm leading-relaxed text-slate-600">
              {modoRedefinir
                ? "Escolha uma nova senha com pelo menos 8 caracteres. O link é válido por 30 minutos e só pode ser usado uma vez."
                : "Informe o e-mail cadastrado. Se houver uma conta ativa, enviaremos um link seguro para criar outra senha."}
            </p>

            {erro && (
              <div
                role="alert"
                className="mb-4 flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
              >
                <ShieldAlert className="h-4 w-4 shrink-0" />
                <span>{erro}</span>
              </div>
            )}

            {modoRedefinir ? (
              <form className="mb-6 space-y-4" onSubmit={salvarNovaSenha}>
                <Input
                  label="Nova senha"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Mínimo de 8 caracteres"
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  value={novaSenha}
                  onChange={(event) => setNovaSenha(event.target.value)}
                  required
                />
                <Input
                  label="Confirmar nova senha"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Digite a senha novamente"
                  leftIcon={<KeyRound className="h-4 w-4" />}
                  value={confirmacao}
                  onChange={(event) => setConfirmacao(event.target.value)}
                  required
                />
                <Button type="submit" size="lg" className="w-full" isLoading={carregando}>
                  Redefinir senha
                </Button>
              </form>
            ) : (
              <form className="mb-6 space-y-4" onSubmit={solicitarLink}>
                <Input
                  label="E-mail"
                  type="email"
                  autoComplete="email"
                  placeholder="nome@fsph.se.gov.br"
                  leftIcon={<Mail className="h-4 w-4" />}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  maxLength={150}
                  required
                />
                <Button type="submit" size="lg" className="w-full" isLoading={carregando}>
                  Enviar link de recuperação
                </Button>
              </form>
            )}
          </>
        )}

        <Button
          type="button"
          variant="primary"
          size="lg"
          className="w-full justify-center"
          onClick={onBackToLogin}
          leftIcon={<ArrowLeft className="h-4 w-4" />}
        >
          Voltar para o login
        </Button>
      </div>
    </div>
  );
};
