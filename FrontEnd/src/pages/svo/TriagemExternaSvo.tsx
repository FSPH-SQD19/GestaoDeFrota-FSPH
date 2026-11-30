import { useEffect, useState, type FormEvent } from "react";
import { RefreshCw, MapPin, Phone, FileText } from "lucide-react";
import { Badge, Button, Card, Select } from "../../components/common";
import { api } from "../../services/api";
import { respostaDeErro } from "../../lib/api";
import type {
  PaginaSolicitacoesExternasSvo,
  SolicitacaoExternaSvo,
} from "../../services/solicitacoesExternasSvoService";

const base = "/api/v1/solicitacoes-externas-svo";
const estados = ["AGUARDANDO_TRIAGEM", "AGUARDANDO_COMPLEMENTACAO"] as const;

export function TriagemExternaSvo() {
  const [estado, setEstado] = useState<(typeof estados)[number]>(estados[0]);
  const [fila, setFila] = useState<PaginaSolicitacoesExternasSvo>();
  const [pagina, setPagina] = useState(1);
  const [versao, setVersao] = useState(0);
  const [selecionada, setSelecionada] = useState<SolicitacaoExternaSvo>();
  const [decisao, setDecisao] = useState("ENCAMINHAR");
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [mensagem, setMensagem] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void api
      .get<PaginaSolicitacoesExternasSvo>(`${base}/triagem`, {
        params: { estado, page: pagina },
        signal: controller.signal,
      })
      .then(({ data }) => {
        const ultima = Math.max(1, data.meta.totalPages);
        if (pagina > ultima) setPagina(ultima);
        else setFila(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted)
          setErro(respostaDeErro(error, "Não foi possível carregar a fila."));
      });
    return () => controller.abort();
  }, [estado, pagina, versao]);

  function mudarPagina(proxima: number) {
    setFila(undefined);
    setSelecionada(undefined);
    setErro("");
    setPagina(proxima);
  }

  async function salvar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selecionada) return;
    const justificativa = String(
      new FormData(event.currentTarget).get("justificativa") ?? "",
    ).trim();
    setEnviando(true);
    setErro("");
    setMensagem("");
    try {
      const { data } = await api.patch<{ mensagem: string }>(`${base}/${selecionada.id}/triagem`, {
        decisao,
        justificativa: justificativa || undefined,
      });
      setMensagem(data.mensagem);
      setSelecionada(undefined);
      setFila(undefined);
      setVersao((valor) => valor + 1);
    } catch (error) {
      setErro(respostaDeErro(error, "Não foi possível registrar a triagem."));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Triagem externa SVO</h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Analise as solicitações recebidas pelo portal externo, peça complementação ou encaminhe
            ao gestor.
          </p>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-64">
            <Select
              label="Fila"
              value={estado}
              disabled={enviando}
              onChange={(event) => {
                setEstado(event.target.value === estados[0] ? estados[0] : estados[1]);
                mudarPagina(1);
              }}
              options={[
                { value: estados[0], label: "Aguardando triagem" },
                { value: estados[1], label: "Aguardando complementação" },
              ]}
            />
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={enviando}
            leftIcon={<RefreshCw className="h-4 w-4" />}
            onClick={() => {
              setErro("");
              setSelecionada(undefined);
              setVersao((valor) => valor + 1);
            }}
          >
            Atualizar fila
          </Button>
        </div>
      </div>

      {erro && (
        <p
          role="alert"
          className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {erro}
        </p>
      )}
      {mensagem && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          {mensagem}
        </p>
      )}
      {!fila && !erro && (
        <Card className="p-8 text-center text-sm text-slate-500">
          <p role="status">Carregando fila…</p>
        </Card>
      )}
      {fila?.data.length === 0 && (
        <Card className="p-10 text-center text-sm text-slate-500">
          <p>Nenhuma solicitação nesta fila.</p>
        </Card>
      )}

      {fila && fila.data.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {fila.data.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={enviando}
                aria-pressed={selecionada?.id === item.id}
                className={`w-full rounded-xl border bg-white p-4 text-left transition-colors cursor-pointer ${
                  selecionada?.id === item.id
                    ? "border-slate-900 ring-1 ring-slate-900"
                    : "border-slate-200 hover:border-slate-300"
                }`}
                onClick={() => {
                  setSelecionada(item);
                  setDecisao(estado === estados[0] ? "ENCAMINHAR" : "RECUSAR");
                  setErro("");
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <strong className="font-mono text-xs font-bold text-slate-900">
                    {item.protocolo}
                  </strong>
                  <Badge variant={estado === estados[0] ? "warning" : "info"} size="sm" dot>
                    {estado === estados[0] ? "Aguardando triagem" : "Aguardando complementação"}
                  </Badge>
                </div>
                <span className="mt-1.5 block text-sm font-semibold text-slate-800">
                  {item.nomeSolicitante}
                </span>
                <span className="mt-1 block truncate text-xs text-slate-500">
                  {item.enderecoOcorrencia}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {fila && fila.meta.totalPages > 1 && (
        <div className="flex items-center justify-between gap-4 pt-2 text-xs text-slate-500">
          <span>
            Página <strong className="text-slate-800">{pagina}</strong> de{" "}
            <strong className="text-slate-800">{fila.meta.totalPages}</strong>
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
        </div>
      )}

      {selecionada && (
        <Card key={selecionada.id} className="space-y-4 p-5">
          <div className="flex items-center justify-between border-b border-slate-200 pb-3">
            <h2 className="font-mono text-lg font-bold text-slate-900">{selecionada.protocolo}</h2>
            <Badge variant="warning" size="sm" dot>
              Em análise da triagem
            </Badge>
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <p className="flex items-center gap-2 text-slate-700">
              <Phone className="h-4 w-4 text-slate-400 shrink-0" />
              <span>
                <strong>{selecionada.nomeSolicitante}</strong> · {selecionada.contato}
              </span>
            </p>
            <p className="flex items-center gap-2 text-slate-700">
              <MapPin className="h-4 w-4 text-slate-400 shrink-0" />
              <span>{selecionada.enderecoOcorrencia}</span>
            </p>
          </div>

          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-sm text-slate-800">
            <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <FileText className="h-3.5 w-3.5" /> Relato da ocorrência
            </p>
            <p className="whitespace-pre-wrap break-words">{selecionada.descricao}</p>
          </div>

          {selecionada.historico
            ?.filter((item) => item.justificativa)
            .map((item, indice) => (
              <p
                key={indice}
                className="rounded-lg border border-amber-200 bg-amber-50/60 p-3 whitespace-pre-wrap break-words text-xs text-slate-700"
              >
                <strong>{item.statusNovo}</strong> · {item.justificativa}
              </p>
            ))}

          <form onSubmit={salvar} className="space-y-4 border-t border-slate-200 pt-4">
            <Select
              label="Decisão"
              value={decisao}
              onChange={(event) => setDecisao(event.target.value)}
            >
              {estado === estados[0] && (
                <>
                  <option value="ENCAMINHAR">Encaminhar ao gestor</option>
                  <option value="SOLICITAR_COMPLEMENTACAO">Pedir complementação</option>
                </>
              )}
              <option value="RECUSAR">Recusar</option>
            </Select>

            <label className="block text-xs font-semibold text-slate-700">
              Justificativa interna
              <textarea
                name="justificativa"
                required={decisao !== "ENCAMINHAR"}
                minLength={5}
                maxLength={500}
                rows={3}
                placeholder="Descreva a avaliação técnica da triagem..."
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white p-3 text-sm font-normal text-slate-900 focus:border-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/10"
              />
            </label>

            <div className="flex justify-end">
              <Button type="submit" isLoading={enviando} disabled={enviando}>
                Registrar triagem
              </Button>
            </div>
          </form>
        </Card>
      )}
    </section>
  );
}
