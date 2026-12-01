import { isAxiosError } from "axios";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { RefreshCw } from "lucide-react";
import { Badge, Button, Card, Select, Textarea } from "../../components/common";
import { respostaDeErro } from "../../lib/api";
import {
  listarFilaTriagemSvo,
  obterDetalheTriagemSvo,
  registrarTriagemSvo,
  type DecisaoTriagemSvo,
  type FilaTriagemSvo,
  type PaginaSolicitacoesExternasSvo,
  type SolicitacaoExternaSvo,
  type StatusSolicitacaoExternaSvo,
} from "../../services/solicitacoesExternasSvoService";

const filas = [
  { estado: "AGUARDANDO_TRIAGEM", rotulo: "Aguardando triagem" },
  { estado: "AGUARDANDO_COMPLEMENTACAO", rotulo: "Aguardando complementação" },
] as const;
const status: Record<
  StatusSolicitacaoExternaSvo,
  { rotulo: string; variante: "warning" | "info" | "success" | "danger" }
> = {
  AGUARDANDO_TRIAGEM: { rotulo: "Aguardando triagem", variante: "warning" },
  DEVOLVIDA_PARA_COMPLEMENTACAO: { rotulo: "Aguardando complementação", variante: "info" },
  AGUARDANDO_GESTOR: { rotulo: "Encaminhada ao gestor", variante: "info" },
  APROVADA: { rotulo: "Aprovada", variante: "success" },
  RECUSADA: { rotulo: "Recusada", variante: "danger" },
};
const decisoes = [
  { value: "ENCAMINHAR", label: "Encaminhar ao gestor" },
  { value: "SOLICITAR_COMPLEMENTACAO", label: "Pedir complementação" },
  { value: "RECUSAR", label: "Recusar" },
] as const;

function BadgeSolicitacao({ situacao }: { situacao: StatusSolicitacaoExternaSvo }) {
  const { variante, rotulo } = status[situacao];
  return (
    <Badge variant={variante} size="sm" dot>
      {rotulo}
    </Badge>
  );
}

export function TriagemExternaSvo() {
  const [estado, setEstado] = useState<FilaTriagemSvo>("AGUARDANDO_TRIAGEM");
  const [pagina, setPagina] = useState(1);
  const [versao, setVersao] = useState(0);
  const [fila, setFila] = useState<PaginaSolicitacoesExternasSvo>();
  const [totais, setTotais] = useState<Partial<Record<FilaTriagemSvo, number>>>({});
  const [selecao, setSelecao] = useState<string>();
  const [detalhe, setDetalhe] = useState<SolicitacaoExternaSvo>();
  const [decisao, setDecisao] = useState<DecisaoTriagemSvo>("ENCAMINHAR");
  const [enviando, setEnviando] = useState(false);
  const registrando = useRef(false);
  const [erroFila, setErroFila] = useState("");
  const [erroDetalhe, setErroDetalhe] = useState("");
  const [feedback, setFeedback] = useState<{ texto: string; conflito?: boolean }>();
  const tituloDetalhe = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const outraFila = estado === filas[0].estado ? filas[1].estado : filas[0].estado;
    void listarFilaTriagemSvo(estado, pagina, controller.signal)
      .then((dados) => {
        if (controller.signal.aborted) return;
        setTotais((atuais) => ({ ...atuais, [estado]: dados.meta.total }));
        const ultima = Math.max(1, dados.meta.totalPages);
        if (pagina > ultima) setPagina(ultima);
        else setFila(dados);
      })
      .catch((erro: unknown) => {
        if (!controller.signal.aborted) {
          setErroFila(respostaDeErro(erro, "Não foi possível carregar a fila."));
        }
      });
    void listarFilaTriagemSvo(outraFila, 1, controller.signal, 1)
      .then((dados) => {
        if (!controller.signal.aborted)
          setTotais((atuais) => ({ ...atuais, [outraFila]: dados.meta.total }));
      })
      .catch(() => {});
    return () => controller.abort();
  }, [estado, pagina, versao]);

  useEffect(() => {
    if (!selecao) return;
    const controller = new AbortController();
    void obterDetalheTriagemSvo(selecao, controller.signal)
      .then((dados) => {
        if (controller.signal.aborted) return;
        setDetalhe(dados);
        setDecisao(dados.status === "AGUARDANDO_TRIAGEM" ? "ENCAMINHAR" : "RECUSAR");
      })
      .catch((erro: unknown) => {
        if (!controller.signal.aborted) {
          setErroDetalhe(respostaDeErro(erro, "Não foi possível abrir a solicitação."));
        }
      });
    return () => controller.abort();
  }, [selecao, versao]);

  useEffect(() => {
    if (detalhe) tituloDetalhe.current?.focus();
  }, [detalhe]);

  function limparDetalhe() {
    setSelecao(undefined);
    setDetalhe(undefined);
    setErroDetalhe("");
  }

  function atualizarFila() {
    limparDetalhe();
    setFila(undefined);
    setTotais({});
    setErroFila("");
    setVersao((valor) => valor + 1);
  }

  function mudarPagina(novaPagina: number) {
    limparDetalhe();
    setFila(undefined);
    setErroFila("");
    setPagina(novaPagina);
  }

  const podeDecidir =
    detalhe?.status === "AGUARDANDO_TRIAGEM" || detalhe?.status === "DEVOLVIDA_PARA_COMPLEMENTACAO";
  const opcoes = detalhe?.status === "AGUARDANDO_TRIAGEM" ? decisoes : decisoes.slice(2);

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!detalhe || !podeDecidir || registrando.current) return;
    const justificativa = String(
      new FormData(event.currentTarget).get("justificativa") ?? "",
    ).trim();
    if ((decisao !== "ENCAMINHAR" || justificativa) && justificativa.length < 5) {
      setErroDetalhe("Informe uma justificativa com pelo menos 5 caracteres.");
      return;
    }
    registrando.current = true;
    setEnviando(true);
    setErroDetalhe("");
    setFeedback(undefined);
    try {
      const mensagem = await registrarTriagemSvo(detalhe.id, decisao, justificativa || undefined);
      setFeedback({ texto: `${detalhe.protocolo} · ${mensagem}` });
      atualizarFila();
    } catch (erro) {
      const codigo = isAxiosError(erro) ? erro.response?.status : undefined;
      if (codigo === 409 || codigo === 404) {
        setFeedback({
          texto:
            "A solicitação mudou ou saiu da fila. A fila está sendo atualizada. Abra o detalhe novamente para revisar.",
          conflito: true,
        });
        atualizarFila();
      } else {
        setErroDetalhe(
          respostaDeErro(erro, "Não foi possível registrar a triagem. Tente novamente."),
        );
      }
    } finally {
      registrando.current = false;
      setEnviando(false);
    }
  }

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-slate-900">Triagem de solicitações externas</h1>
        <Button
          type="button"
          variant="outline"
          disabled={enviando}
          onClick={atualizarFila}
          leftIcon={<RefreshCw className="h-4 w-4" />}
        >
          Atualizar fila
        </Button>
      </header>
      <div role="group" aria-label="Filtrar fila de triagem" className="grid gap-3 sm:grid-cols-2">
        {filas.map(({ estado: filtro, rotulo }) => (
          <button
            key={filtro}
            type="button"
            aria-pressed={estado === filtro}
            disabled={enviando}
            onClick={() => {
              if (estado === filtro) return;
              setEstado(filtro);
              mudarPagina(1);
            }}
            className={`flex min-h-14 items-center justify-between gap-3 rounded-lg border bg-white px-4 py-3 text-left text-sm font-semibold focus-visible:outline-2 focus-visible:outline-slate-900 ${estado === filtro ? "border-slate-900" : "border-slate-200"}`}
          >
            <span>{rotulo}</span>
            <Badge variant={filtro === filas[0].estado ? "warning" : "info"}>
              {totais[filtro] ?? "—"}
            </Badge>
          </button>
        ))}
      </div>

      {feedback && (
        <p
          role={feedback.conflito ? "alert" : "status"}
          className={`rounded-lg p-3 text-sm ${feedback.conflito ? "bg-amber-50 text-amber-950" : "bg-emerald-50 text-emerald-900"}`}
        >
          {feedback.texto}
        </p>
      )}
      {erroFila && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
          {erroFila}
        </p>
      )}
      {!fila && !erroFila && (
        <p role="status" className="text-sm text-slate-700">
          Carregando fila…
        </p>
      )}
      {fila?.data.length === 0 && (
        <Card className="p-6 text-center text-sm text-slate-700">
          Nenhuma solicitação nesta fila.
        </Card>
      )}

      {fila && fila.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {fila.data.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={enviando}
                aria-pressed={selecao === item.id}
                className={`w-full space-y-1 rounded-xl border bg-white p-4 text-left focus-visible:outline-2 focus-visible:outline-slate-900 ${selecao === item.id ? "border-slate-900" : "border-slate-200"}`}
                onClick={() => {
                  if (selecao === item.id) {
                    limparDetalhe();
                    return;
                  }
                  setDetalhe(undefined);
                  setErroDetalhe("");
                  setSelecao(item.id);
                }}
              >
                <span className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="font-mono text-sm">{item.protocolo}</strong>
                  <BadgeSolicitacao situacao={item.status} />
                </span>
                <span className="block break-words text-sm font-semibold">
                  {item.nomeSolicitante}
                </span>
                <span className="block break-words text-sm text-slate-700">
                  {item.enderecoOcorrencia}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {fila && fila.meta.totalPages > 1 && (
        <nav
          aria-label="Páginas da fila de triagem"
          className="flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span>
            Página {pagina} de {fila.meta.totalPages}
          </span>
          <div className="flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enviando || pagina <= 1}
              onClick={() => mudarPagina(pagina - 1)}
            >
              Anterior
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={enviando || pagina >= fila.meta.totalPages}
              onClick={() => mudarPagina(pagina + 1)}
            >
              Próxima
            </Button>
          </div>
        </nav>
      )}

      {selecao && !detalhe && !erroDetalhe && <p role="status">Carregando detalhes…</p>}
      {erroDetalhe && !detalhe && (
        <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
          {erroDetalhe}
        </p>
      )}
      {detalhe && (
        <Card key={detalhe.id} className="space-y-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
            <h2 ref={tituloDetalhe} tabIndex={-1} className="text-lg font-bold">
              Solicitação {detalhe.protocolo}
            </h2>
            <BadgeSolicitacao situacao={detalhe.status} />
          </div>
          <dl className="grid gap-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="font-semibold">Contato</dt>
              <dd className="break-words">
                {[detalhe.nomeSolicitante, detalhe.contato, detalhe.contatoEmail]
                  .filter(Boolean)
                  .join(" · ") || "Não informado"}
              </dd>
            </div>
            <div>
              <dt className="font-semibold">Endereço da ocorrência</dt>
              <dd className="break-words">{detalhe.enderecoOcorrencia || "Não informado"}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="font-semibold">Relato da ocorrência</dt>
              <dd className="whitespace-pre-wrap break-words">
                {detalhe.descricao || "Não informado"}
              </dd>
            </div>
          </dl>
          {!!detalhe.historico?.length && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Histórico da solicitação</h3>
              <ol className="space-y-2">
                {detalhe.historico.map((item, indice) => (
                  <li key={indice} className="space-y-1 rounded-lg bg-slate-50 p-3 text-sm">
                    <BadgeSolicitacao situacao={item.statusNovo} />
                    {(item.autorNome || item.criadoEm) && (
                      <p className="text-slate-700">
                        {[
                          item.autorNome,
                          item.criadoEm ? new Date(item.criadoEm).toLocaleString("pt-BR") : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </p>
                    )}
                    {item.justificativa && (
                      <p className="whitespace-pre-wrap break-words">{item.justificativa}</p>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          )}
          {podeDecidir ? (
            <form onSubmit={salvar} className="space-y-3 border-t border-slate-200 pt-4">
              <Select
                label="Decisão"
                value={decisao}
                disabled={enviando}
                onChange={(event) => setDecisao(event.target.value as DecisaoTriagemSvo)}
                options={[...opcoes]}
              />
              <Textarea
                label="Justificativa interna"
                name="justificativa"
                required={decisao !== "ENCAMINHAR"}
                minLength={5}
                maxLength={500}
                rows={3}
                disabled={enviando}
              />
              {erroDetalhe && (
                <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-900">
                  {erroDetalhe}
                </p>
              )}
              <Button type="submit" isLoading={enviando} disabled={enviando}>
                Registrar triagem
              </Button>
            </form>
          ) : (
            <p className="text-sm text-slate-700">
              Este protocolo já saiu da triagem. Atualize a fila para continuar.
            </p>
          )}
        </Card>
      )}
    </div>
  );
}
