import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  MapPin,
  Search,
} from "lucide-react";
import { Badge, Button, Card, Input } from "../../components/common";
import { chamadoAbertoParaSla, formatarDuracaoSla, minutosDesde } from "../../lib/svoSla";
import { cn } from "../../lib/utils";
import {
  FILTROS,
  classificarChamado,
  STATUS_CHAMADO_LABEL,
  STATUS_CHAMADO_VARIANT,
  proximaEtapaColeta,
  formatarDataHoraColeta,
} from "./svoApresentacao";
import type { ChamadoSvo } from "../../services/svo";
import type { useSvoDados } from "./useSvoDados";
import { useAgora } from "./useAgora";

type Props = Pick<
  ReturnType<typeof useSvoDados>,
  | "chamados"
  | "busca"
  | "etapa"
  | "page"
  | "totalPages"
  | "totalRegistros"
  | "carregando"
  | "handleBuscaChange"
  | "handleFiltroChange"
  | "limparFiltros"
  | "mudarPagina"
> & {
  processandoAcaoId: string | null;
  abrirTriagem: (chamado: ChamadoSvo) => void;
  abrirEmissaoOrdem: (chamado: ChamadoSvo) => void;
  abrirDetalhes: (chamado: ChamadoSvo) => void;
  handleEtapaColeta: (chamado: ChamadoSvo, cancelar?: boolean) => void;
  somenteExterno?: boolean;
};

export function FilaChamadosSvo({
  chamados,
  busca,
  etapa,
  page,
  totalPages,
  totalRegistros,
  carregando,
  handleBuscaChange,
  handleFiltroChange,
  limparFiltros,
  mudarPagina,
  processandoAcaoId,
  abrirTriagem,
  abrirEmissaoOrdem,
  abrirDetalhes,
  handleEtapaColeta,
  somenteExterno = false,
}: Props) {
  const agora = useAgora();

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex flex-col gap-4 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-sm font-semibold text-slate-900">
              {somenteExterno ? "Minhas solicitações SVO" : "Fila de chamados"}
            </h2>
            <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
              {totalRegistros}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {somenteExterno
              ? "Acompanhe o andamento público das suas solicitações."
              : "Acompanhe o atendimento, a triagem e a execução das ordens de coleta."}
          </p>
        </div>
        <div className="w-full sm:max-w-[260px]">
          <Input
            aria-label="Buscar chamado"
            value={busca}
            onChange={(e) => handleBuscaChange(e.target.value)}
            placeholder={somenteExterno ? "Buscar por protocolo" : "Protocolo, nome ou endereço"}
            leftIcon={<Search className="h-4 w-4" />}
          />
        </div>
      </div>

      <div className="flex gap-1 overflow-x-auto border-b border-slate-200 px-4 pt-2.5">
        {FILTROS.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => handleFiltroChange(f.id)}
            className={cn(
              "whitespace-nowrap border-b-2 px-3 pb-2.5 text-xs font-semibold transition-colors",
              etapa === f.id
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800",
            )}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="divide-y divide-slate-200/70">
        {carregando && chamados.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            Carregando solicitações do SVO...
          </div>
        ) : (
          chamados.map((c) => {
            const statusOp = classificarChamado(c);
            const protocolo = c.numeroProtocolo ?? c.id;
            const processandoEste = processandoAcaoId === c.id;
            const proximaEtapa =
              !somenteExterno && c.ordemColeta ? proximaEtapaColeta(c.ordemColeta.status) : null;
            const minutosAbertos =
              !somenteExterno && chamadoAbertoParaSla(c) ? minutosDesde(c.criadoEm, agora) : null;
            const ultimoEventoPublico =
              c.historicoPublico && c.historicoPublico.length > 0
                ? c.historicoPublico[c.historicoPublico.length - 1]
                : null;

            return (
              <article key={c.id} className="p-4 transition-colors hover:bg-slate-50/70 sm:px-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold tracking-wide text-slate-900">
                        {protocolo}
                      </span>
                      <Badge size="sm" variant={STATUS_CHAMADO_VARIANT[statusOp]} dot>
                        {STATUS_CHAMADO_LABEL[statusOp]}
                      </Badge>
                      {minutosAbertos != null && (
                        <Badge size="sm" variant="warning">
                          SLA {formatarDuracaoSla(minutosAbertos)}
                        </Badge>
                      )}
                      {!somenteExterno && c.ordemColeta?.veiculo && (
                        <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          {c.ordemColeta.veiculo.placa}
                        </span>
                      )}
                    </div>

                    {somenteExterno ? (
                      <div className="mt-1.5 space-y-1">
                        <p className="text-sm font-medium text-slate-800">
                          {ultimoEventoPublico?.mensagem ??
                            "Solicitação registrada. Aguardando atualização."}
                        </p>
                        <p className="inline-flex items-center gap-1 text-xs text-slate-500">
                          <Clock className="h-3.5 w-3.5 text-slate-400" />
                          Abertura: {formatarDataHoraColeta(c.criadoEm)}
                        </p>
                      </div>
                    ) : (
                      <>
                        <p className="mt-1.5 line-clamp-1 text-sm font-semibold text-slate-900">
                          {c.nomeFalecido || "Identificação não informada"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {c.enderecoOcorrencia || "Endereço não informado"}
                          </span>
                          {c.ordemColeta?.numeroDeclaracaoObito && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <FileText className="h-3.5 w-3.5 text-slate-400" />
                              DO: {c.ordemColeta.numeroDeclaracaoObito}
                            </span>
                          )}
                        </div>
                      </>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {!somenteExterno && statusOp === "EM_ANALISE" && (
                      <Button size="sm" onClick={() => abrirTriagem(c)}>
                        Iniciar triagem
                      </Button>
                    )}
                    {!somenteExterno && statusOp === "AGUARDANDO_ORDEM" && (
                      <Button size="sm" onClick={() => abrirEmissaoOrdem(c)}>
                        Emitir ordem
                      </Button>
                    )}
                    {!somenteExterno && proximaEtapa && (
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<Check className="h-3.5 w-3.5 shrink-0" />}
                        onClick={() => handleEtapaColeta(c)}
                        disabled={!!processandoAcaoId}
                      >
                        {processandoEste ? "Registrando..." : proximaEtapa.label}
                      </Button>
                    )}
                    {!somenteExterno && statusOp === "AGUARDANDO_DESPACHO" && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!!processandoAcaoId}
                        onClick={() => handleEtapaColeta(c, true)}
                      >
                        Cancelar ordem
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant={somenteExterno ? "outline" : "ghost"}
                      onClick={() => abrirDetalhes(c)}
                      aria-label={`Ver detalhes ${protocolo}`}
                    >
                      {somenteExterno ? "Ver histórico" : <ChevronRight className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
              </article>
            );
          })
        )}

        {!carregando && chamados.length === 0 && (
          <div className="p-10 text-center text-sm text-slate-500">
            Nenhum chamado encontrado para os filtros selecionados.
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <span className="tabular-nums">
          Página <strong>{page}</strong> de <strong>{totalPages}</strong> ({totalRegistros}{" "}
          {totalRegistros === 1 ? "chamado" : "chamados"})
        </span>
        <div className="flex items-center gap-2">
          {(busca || etapa !== "TODOS") && (
            <button
              type="button"
              onClick={limparFiltros}
              className="mr-2 font-semibold text-slate-700 hover:text-slate-900"
            >
              Limpar filtros <ArrowUpRight className="inline h-3.5 w-3.5" />
            </button>
          )}
          <Button
            size="sm"
            variant="outline"
            disabled={page <= 1 || carregando}
            onClick={() => mudarPagina(page - 1)}
            leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
          >
            Anterior
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={page >= totalPages || carregando}
            onClick={() => mudarPagina(page + 1)}
            rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
          >
            Próxima
          </Button>
        </div>
      </div>
    </Card>
  );
}
