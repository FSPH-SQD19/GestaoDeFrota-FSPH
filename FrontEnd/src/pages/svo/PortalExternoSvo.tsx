import { isAxiosError } from "axios";
import { useEffect, useRef, useState, type ComponentProps, type FormEvent } from "react";
import { NotificacoesDropdown } from "../../components/layout/NotificacoesDropdown";
import { useAuth } from "../../contexts/auth";
import { respostaDeErro } from "../../lib/api";
import { api, resetCsrf } from "../../services/api";
import { startBrowserSession } from "../../services/browserSession";
import { dispararAtualizacaoNotificacoes } from "../../services/notificacoesService";

const base = "/api/v1/svo/solicitacoes-externas";
const foco =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900";
const campo = `block w-full rounded-lg border border-slate-500 bg-white px-3 py-2 ${foco}`;
const botao = `min-h-11 rounded-lg bg-slate-900 px-4 py-2 text-white disabled:opacity-60 ${foco}`;
const link = `inline-flex min-h-11 items-center rounded px-2 text-slate-900 underline ${foco}`;
const painel = "min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-6";
const timeout = 15_000;

type Resumo = {
  id: string;
  protocolo: string;
  situacao: string;
  mensagem: string;
  permiteComplementar: boolean;
  atualizadoEm: string;
};
type Evento = { situacao: string; ocorridoEm: string };

function Campo({ rotulo, ...props }: ComponentProps<"input"> & { rotulo: string }) {
  return (
    <label className="block space-y-1">
      <span>{rotulo}</span>
      <input {...props} required className={campo} />
    </label>
  );
}

function Erro({ mensagem }: { mensagem: string }) {
  return mensagem ? (
    <p role="alert" className="break-words rounded-lg bg-red-50 p-3 text-red-900">
      {mensagem}
    </p>
  ) : null;
}

function mensagemPortal(error: unknown, fallback: string) {
  if (isAxiosError(error)) {
    if (error.response?.status === 401)
      return "Sua sessão expirou. Entre novamente para continuar.";
    if (error.response?.status === 403)
      return "A ação não foi autorizada. Confira sua sessão e tente novamente.";
    if (error.response && error.response.status >= 500)
      return "O atendimento está indisponível no momento. Tente novamente em instantes.";
  }
  return respostaDeErro(error, fallback);
}

function Historico({ id }: { id: string }) {
  const [eventos, setEventos] = useState<Evento[]>();
  const [erro, setErro] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ historico: Evento[] }>(`${base}/${encodeURIComponent(id)}`, {
        signal: controller.signal,
        timeout,
      })
      .then(({ data }) => setEventos(data.historico))
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setErro(mensagemPortal(error, "Não foi possível ler o histórico."));
      });
    return () => controller.abort();
  }, [id]);

  if (erro) return <p role="alert">{erro}</p>;
  if (!eventos) return <p role="status">Carregando histórico…</p>;
  return (
    <ol className="space-y-1 text-sm">
      {eventos.map((evento, indice) => (
        <li key={`${evento.ocorridoEm}-${indice}`}>
          {evento.situacao} ·{" "}
          <time dateTime={evento.ocorridoEm}>
            {new Date(evento.ocorridoEm).toLocaleString("pt-BR")}
          </time>
        </li>
      ))}
    </ol>
  );
}

export function AcessoExternoSvo({
  cadastro = false,
  sessaoExpirada = false,
  acessoNegado = false,
  onLogin,
}: {
  cadastro?: boolean;
  sessaoExpirada?: boolean;
  acessoNegado?: boolean;
  onLogin?: () => void;
}) {
  const { login, logout } = useAuth();
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function entrar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (enviando) return;
    const dados = Object.fromEntries(new FormData(event.currentTarget));
    setErro("");
    setEnviando(true);
    try {
      if (cadastro) {
        await api.post("/api/v1/auth/cadastro-externo", dados, { timeout });
        resetCsrf();
        startBrowserSession();
        window.location.replace("/portal-svo");
      } else {
        await login({ usuario: String(dados.email), senha: String(dados.senha) });
        onLogin?.();
      }
    } catch (error) {
      setErro(
        mensagemPortal(
          error,
          cadastro ? "Não foi possível criar sua conta." : "Não foi possível entrar.",
        ),
      );
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="min-h-dvh bg-slate-50 p-4 text-slate-900 sm:p-10">
      <section className={`mx-auto mt-4 max-w-md ${painel}`} aria-labelledby="titulo-portal">
        <h1 id="titulo-portal" className="text-2xl font-semibold">
          Portal de atendimento SVO
        </h1>
        {acessoNegado ? (
          <>
            <Erro mensagem="Este portal é exclusivo para contas de solicitante externo. Saia para usar outra conta." />
            <button type="button" className={botao} onClick={() => void logout()}>
              Sair da conta
            </button>
            <a href="/" className={link}>
              Voltar ao sistema
            </a>
          </>
        ) : (
          <>
            <h2 className="text-lg font-semibold">
              {cadastro ? "Criar conta" : "Entrar no portal"}
            </h2>
            {sessaoExpirada && (
              <p role="status">Sua sessão expirou. Entre novamente para continuar.</p>
            )}
            <form onSubmit={entrar} className="space-y-4">
              <p className="text-sm text-slate-700">Todos os campos são obrigatórios.</p>
              {cadastro && (
                <Campo
                  name="nome"
                  rotulo="Nome completo"
                  autoComplete="name"
                  minLength={2}
                  maxLength={150}
                />
              )}
              <Campo
                name="email"
                rotulo="E-mail"
                type="email"
                autoComplete="email"
                maxLength={150}
              />
              {cadastro && (
                <Campo
                  name="telefone"
                  rotulo="Telefone com DDD"
                  type="tel"
                  autoComplete="tel-national"
                  maxLength={20}
                />
              )}
              <Campo
                name="senha"
                rotulo="Senha"
                type="password"
                autoComplete={cadastro ? "new-password" : "current-password"}
                minLength={cadastro ? 8 : undefined}
              />
              <Erro mensagem={erro} />
              <p role="status" className="sr-only">
                {enviando ? "Aguarde, validando acesso." : ""}
              </p>
              <button className={botao} disabled={enviando}>
                {enviando ? "Aguarde…" : cadastro ? "Criar conta" : "Entrar"}
              </button>
            </form>
            <a className={link} href={cadastro ? "/portal-svo" : "/portal-svo/cadastro"}>
              {cadastro ? "Voltar para o login" : "Ainda não tenho conta"}
            </a>
          </>
        )}
      </section>
    </main>
  );
}

export function PortalExternoSvo() {
  const { logout } = useAuth();
  const [lista, setLista] = useState<Resumo[]>([]);
  const [historico, setHistorico] = useState<string>();
  const [pagina, setPagina] = useState(1);
  const [total, setTotal] = useState(0);
  const [atualizacao, setAtualizacao] = useState(0);
  const [carregando, setCarregando] = useState(true);
  const [erroLista, setErroLista] = useState("");
  const [erroEnvio, setErroEnvio] = useState<{ id?: string; mensagem: string }>();
  const [mensagem, setMensagem] = useState("");
  const [enviando, setEnviando] = useState<string>();
  const [identificacaoObrigatoria, setIdentificacaoObrigatoria] = useState(false);
  const identificacao = useRef<HTMLInputElement>(null);
  const chave = useRef<string | undefined>(undefined);

  useEffect(() => {
    if (identificacaoObrigatoria) identificacao.current?.focus();
  }, [identificacaoObrigatoria]);

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<{ data: Resumo[]; meta: { totalPages: number } }>(base, {
        params: { page: pagina },
        signal: controller.signal,
        timeout,
      })
      .then(({ data }) => {
        setLista(data.data);
        setTotal(data.meta.totalPages);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        setLista([]);
        setTotal(0);
        setErroLista(mensagemPortal(error, "Não foi possível carregar suas solicitações."));
      })
      .finally(() => {
        if (!controller.signal.aborted) setCarregando(false);
      });
    return () => controller.abort();
  }, [pagina, atualizacao]);

  function carregar(proxima = pagina) {
    setErroLista("");
    setCarregando(true);
    setPagina(proxima);
    setAtualizacao((valor) => valor + 1);
  }

  async function enviar(event: FormEvent<HTMLFormElement>, id?: string) {
    event.preventDefault();
    if (enviando) return;
    const form = event.currentTarget;
    const dados = Object.fromEntries(new FormData(form));
    setErroEnvio(undefined);
    setMensagem("");
    setEnviando(id ?? "nova");
    try {
      if (id) {
        await api.patch(`${base}/${encodeURIComponent(id)}/complementacao`, dados, { timeout });
        setMensagem("Complementação enviada. A solicitação voltou para análise.");
      } else {
        chave.current ??= crypto.randomUUID();
        const { data } = await api.post<Resumo>(base, dados, {
          headers: { "Idempotency-Key": chave.current },
          timeout,
        });
        chave.current = undefined;
        setMensagem(`Solicitação recebida. Protocolo ${data.protocolo}.`);
      }
      form.reset();
      dispararAtualizacaoNotificacoes();
      carregar(id ? pagina : 1);
    } catch (error) {
      const precisaIdentificacao =
        !id &&
        !identificacaoObrigatoria &&
        isAxiosError<{ errors?: { campo?: string }[] }>(error) &&
        error.response?.status === 400 &&
        Array.isArray(error.response.data?.errors) &&
        error.response.data.errors.some((item) => item?.campo === "nomeFalecido");
      if (precisaIdentificacao) setIdentificacaoObrigatoria(true);
      setErroEnvio({
        id,
        mensagem: precisaIdentificacao
          ? "O serviço exige a identificação do falecido para registrar esta solicitação."
          : mensagemPortal(error, "Não foi possível enviar. Tente novamente."),
      });
    } finally {
      setEnviando(undefined);
    }
  }

  return (
    <main className="min-h-dvh bg-slate-50 p-4 text-slate-900 sm:p-8">
      <div className="mx-auto max-w-5xl space-y-5">
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-2xl font-semibold">Portal de atendimento SVO</h1>
          <div className="flex items-center gap-3">
            <NotificacoesDropdown />
            <button type="button" className={link} onClick={() => void logout()}>
              Sair
            </button>
          </div>
        </header>
        <p
          role="status"
          className={mensagem ? "rounded-lg bg-emerald-50 p-3 text-emerald-950" : "sr-only"}
        >
          {mensagem}
        </p>
        <div className="grid items-start gap-5 md:grid-cols-2">
          <section className={painel} aria-labelledby="nova-solicitacao">
            <h2 id="nova-solicitacao" className="text-lg font-semibold">
              Nova solicitação
            </h2>
            <form onSubmit={(event) => void enviar(event)} className="space-y-4">
              <p className="text-sm text-slate-700">
                Todos os campos exibidos são obrigatórios. Informe apenas o necessário para o
                atendimento.
              </p>
              <Campo
                name="contatoNome"
                rotulo="Nome do contato"
                autoComplete="name"
                minLength={2}
                maxLength={150}
              />
              <Campo
                name="contatoTelefone"
                rotulo="Telefone do contato com DDD"
                type="tel"
                autoComplete="tel-national"
                maxLength={20}
              />
              <Campo
                name="enderecoOcorrencia"
                rotulo="Endereço da ocorrência"
                minLength={5}
                maxLength={300}
              />
              {identificacaoObrigatoria && (
                <Campo
                  ref={identificacao}
                  name="nomeFalecido"
                  rotulo="Identificação do falecido"
                  autoComplete="off"
                  minLength={2}
                  maxLength={150}
                />
              )}
              <label className="block space-y-1">
                <span>Descrição da ocorrência</span>
                <textarea
                  name="relatoOcorrencia"
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={4}
                  className={campo}
                  aria-describedby="orientacao-svo"
                />
              </label>
              <p id="orientacao-svo" className="text-sm text-slate-700">
                Evite incluir documentos, dados clínicos ou dados de terceiros na descrição.
              </p>
              <Erro mensagem={erroEnvio && !erroEnvio.id ? erroEnvio.mensagem : ""} />
              <button className={botao} disabled={!!enviando}>
                {enviando === "nova" ? "Enviando solicitação…" : "Enviar solicitação"}
              </button>
            </form>
          </section>
          <section className={painel} aria-labelledby="minhas-solicitacoes">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="minhas-solicitacoes" className="text-lg font-semibold">
                Minhas solicitações
              </h2>
              <button
                type="button"
                className={link}
                disabled={carregando || !!enviando}
                onClick={() => carregar()}
              >
                Atualizar
              </button>
            </div>
            <Erro mensagem={erroLista} />
            {carregando && <p role="status">Carregando solicitações…</p>}
            {!carregando && !erroLista && lista.length === 0 && (
              <p>Nenhuma solicitação encontrada.</p>
            )}
            {!carregando && lista.length > 0 && (
              <ul className="space-y-3">
                {lista.map((item) => (
                  <li key={item.id} className="space-y-2 break-words rounded-lg bg-slate-50 p-3">
                    <h3 id={`protocolo-${item.id}`} className="font-semibold">
                      {item.protocolo} · {item.situacao}
                    </h3>
                    <p>{item.mensagem}</p>
                    <button
                      type="button"
                      className={link}
                      aria-expanded={historico === item.id}
                      aria-controls={`historico-${item.id}`}
                      onClick={() => setHistorico(historico === item.id ? undefined : item.id)}
                    >
                      Histórico do protocolo
                    </button>
                    {historico === item.id && (
                      <div id={`historico-${item.id}`}>
                        <Historico key={item.atualizadoEm} id={item.id} />
                      </div>
                    )}
                    {item.permiteComplementar && (
                      <form
                        aria-labelledby={`protocolo-${item.id}`}
                        onSubmit={(event) => void enviar(event, item.id)}
                        className="space-y-2"
                      >
                        <label className="block">
                          Informações complementares
                          <textarea
                            name="complemento"
                            required
                            minLength={5}
                            maxLength={1000}
                            rows={3}
                            className={campo}
                          />
                        </label>
                        <Erro mensagem={erroEnvio?.id === item.id ? erroEnvio.mensagem : ""} />
                        <button className={botao} disabled={!!enviando}>
                          {enviando === item.id ? "Enviando complemento…" : "Enviar complemento"}
                        </button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            )}
            {total > 1 && (
              <nav
                aria-label="Páginas das solicitações"
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <button
                  type="button"
                  className={link}
                  disabled={pagina <= 1 || carregando}
                  onClick={() => carregar(pagina - 1)}
                >
                  Anterior
                </button>
                <span>
                  Página {pagina} de {total}
                </span>
                <button
                  type="button"
                  className={link}
                  disabled={pagina >= total || carregando}
                  onClick={() => carregar(pagina + 1)}
                >
                  Próxima
                </button>
              </nav>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}
