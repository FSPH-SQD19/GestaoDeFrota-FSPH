import { useState } from "react";
import { AlertCircle, CheckCircle2, Plus, RefreshCw, X } from "lucide-react";
import { Button } from "../../components/common";
import { useAuth } from "../../contexts/auth";
import { ehSolicitanteExternoSvo } from "../../lib/svoPermissoes";
import { cn } from "../../lib/utils";
import {
  avancarEtapaColetaSvo,
  cancelarOrdemColetaSvo,
  concluirDesinfeccaoSvo,
  extrairErroSvo,
  type ChamadoSvo,
  type ViaturaSvo,
} from "../../services/svo";
import { useSvoDados } from "./useSvoDados";
import { IndicadoresSvo } from "./IndicadoresSvo";
import { PlantaoSvo } from "./PlantaoSvo";
import { FilaChamadosSvo } from "./FilaChamadosSvo";
import { FrotaSvo } from "./FrotaSvo";
import { RegistrarChamadoModal } from "./RegistrarChamadoModal";
import { TriagemChamadoModal } from "./TriagemChamadoModal";
import { OrdemColetaModal } from "./OrdemColetaModal";
import { DetalhesChamadoModal } from "./DetalhesChamadoModal";
import { TriagemExternaSvo } from "./TriagemExternaSvo";
import { proximaEtapaColeta } from "./svoApresentacao";

type ModalSvo = "REGISTRO" | "TRIAGEM" | "ORDEM" | "DETALHE" | null;

const abasSvo = [
  { id: "operacao", rotulo: "Operação e chamados" },
  { id: "externas", rotulo: "Solicitações externas" },
] as const;

export function SvoPage() {
  const { user } = useAuth();
  const [aba, setAba] = useState<(typeof abasSvo)[number]["id"]>("operacao");

  if (!user?.roles.includes("SVO")) return <OperacaoSvo />;

  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Áreas do SVO"
        className="flex flex-wrap gap-2 border-b border-slate-200"
      >
        {abasSvo.map(({ id, rotulo }) => (
          <button
            key={id}
            id={`svo-aba-${id}`}
            type="button"
            role="tab"
            aria-controls={`svo-painel-${id}`}
            aria-selected={aba === id}
            tabIndex={aba === id ? 0 : -1}
            onClick={() => setAba(id)}
            onKeyDown={(event) => {
              const proxima =
                event.key === "Home"
                  ? "operacao"
                  : event.key === "End"
                    ? "externas"
                    : ["ArrowLeft", "ArrowRight"].includes(event.key)
                      ? id === "operacao"
                        ? "externas"
                        : "operacao"
                      : null;
              if (!proxima) return;
              event.preventDefault();
              setAba(proxima);
              document.getElementById(`svo-aba-${proxima}`)?.focus();
            }}
            className={cn(
              "min-h-11 rounded-t-lg border-b-2 px-3 text-sm font-semibold focus-visible:outline-2 focus-visible:outline-slate-900",
              aba === id
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-600 hover:bg-slate-50",
            )}
          >
            {rotulo}
          </button>
        ))}
      </div>
      <section
        id="svo-painel-operacao"
        role="tabpanel"
        aria-labelledby="svo-aba-operacao"
        hidden={aba !== "operacao"}
      >
        {aba === "operacao" && <OperacaoSvo />}
      </section>
      <section
        id="svo-painel-externas"
        role="tabpanel"
        aria-labelledby="svo-aba-externas"
        hidden={aba !== "externas"}
      >
        {aba === "externas" && <TriagemExternaSvo />}
      </section>
    </div>
  );
}

function OperacaoSvo() {
  const { user } = useAuth();
  const somenteExterno = ehSolicitanteExternoSvo(user?.roles);
  const dados = useSvoDados({ somenteExterno });
  const {
    carregando,
    erroPagina,
    erroRecursos,
    setErroPagina,
    setErroRecursos,
    dispararRecarregamento,
  } = dados;
  const [processandoAcaoId, setProcessandoAcaoId] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");
  const [selecionado, setSelecionado] = useState<ChamadoSvo | null>(null);
  const [modal, setModal] = useState<ModalSvo>(null);

  const fecharModal = () => {
    setModal(null);
    setSelecionado(null);
  };
  const abrirRegistro = () => {
    setSelecionado(null);
    setModal("REGISTRO");
  };
  const abrirTriagem = (chamado: ChamadoSvo) => {
    if (somenteExterno) return;
    setSelecionado(chamado);
    setModal("TRIAGEM");
  };
  const abrirEmissaoOrdem = (chamado: ChamadoSvo) => {
    if (somenteExterno) return;
    setSelecionado(chamado);
    setModal("ORDEM");
  };
  const abrirDetalhes = (chamado: ChamadoSvo) => {
    setSelecionado(chamado);
    setModal("DETALHE");
  };
  const concluirFormulario = (mensagem: string) => {
    fecharModal();
    setAviso(mensagem);
    dispararRecarregamento();
  };

  const handleEtapaColeta = async (chamado: ChamadoSvo, cancelar = false) => {
    if (somenteExterno || processandoAcaoId) return;
    const ordem = chamado.ordemColeta;
    if (!ordem) return;
    const proxima = proximaEtapaColeta(ordem.status);
    if (!cancelar && !proxima) return;
    setProcessandoAcaoId(chamado.id);
    setErroPagina("");

    try {
      if (cancelar) await cancelarOrdemColetaSvo(ordem.id);
      else if (proxima) await avancarEtapaColetaSvo(ordem.id, proxima.status);
      const protocolo = chamado.numeroProtocolo ?? chamado.id;
      setAviso(
        cancelar
          ? `Ordem do chamado ${protocolo} cancelada.`
          : proxima?.status === "ENTREGUE_SVO"
            ? `Coleta do chamado ${protocolo} concluída. Quando não houver outras ordens ativas na viatura, ela entra em desinfecção obrigatória.`
            : `Etapa do chamado ${protocolo} registrada.`,
      );
      dispararRecarregamento();
    } catch (erro: unknown) {
      setErroPagina(extrairErroSvo(erro, "Não foi possível atualizar a ordem de coleta."));
    } finally {
      setProcessandoAcaoId(null);
    }
  };

  const handleConcluirDesinfeccao = async (viatura: ViaturaSvo) => {
    if (somenteExterno || processandoAcaoId) return;
    setProcessandoAcaoId(viatura.id);
    setErroPagina("");

    try {
      await concluirDesinfeccaoSvo(viatura.id);
      setAviso(
        `Desinfecção confirmada: viatura ${viatura.modelo} (${viatura.placa}) liberada para novas coletas.`,
      );
      dispararRecarregamento();
    } catch (erro: unknown) {
      setErroPagina(extrairErroSvo(erro, "Não foi possível confirmar a desinfecção da viatura."));
    } finally {
      setProcessandoAcaoId(null);
    }
  };

  const rotuloAcesso = somenteExterno
    ? "Solicitante externo"
    : user?.roles.includes("ADMIN")
      ? "Administrador"
      : "Atendente SVO";

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-[26px]">
            {somenteExterno ? "Minhas solicitações SVO" : "Central de operações SVO"}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {somenteExterno
              ? "Registre solicitações e acompanhe o histórico público com data e hora."
              : "Chamados, triagem e disponibilidade das viaturas em tempo real."}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden border-r border-slate-200 pr-3 text-right sm:block">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Acesso
            </p>
            <p className="text-xs font-semibold text-slate-700">{rotuloAcesso}</p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={() => dispararRecarregamento()}
              disabled={carregando}
              aria-label="Atualizar dados SVO"
              leftIcon={<RefreshCw className={cn("h-4 w-4", carregando && "animate-spin")} />}
            >
              Atualizar
            </Button>
            <Button onClick={abrirRegistro} leftIcon={<Plus className="h-4 w-4" />}>
              {somenteExterno ? "Nova solicitação" : "Registrar chamado"}
            </Button>
          </div>
        </div>
      </div>

      {aviso && (
        <div
          role="status"
          className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            {aviso}
          </span>
          <button type="button" aria-label="Fechar aviso" onClick={() => setAviso("")}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {(erroPagina || erroRecursos) && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 shrink-0" />
            {erroPagina || erroRecursos}
          </span>
          <button
            type="button"
            aria-label="Fechar erro"
            onClick={() => {
              setErroPagina("");
              setErroRecursos("");
            }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {!somenteExterno && (
        <>
          <IndicadoresSvo indicadores={dados.indicadores} totalViaturas={dados.viaturas.length} />
          <PlantaoSvo {...dados} />
        </>
      )}

      {somenteExterno ? (
        <FilaChamadosSvo
          {...dados}
          somenteExterno
          processandoAcaoId={processandoAcaoId}
          abrirTriagem={abrirTriagem}
          abrirEmissaoOrdem={abrirEmissaoOrdem}
          abrirDetalhes={abrirDetalhes}
          handleEtapaColeta={handleEtapaColeta}
        />
      ) : (
        <div className="grid items-start gap-5 2xl:grid-cols-[minmax(0,1.55fr)_minmax(360px,0.9fr)]">
          <FilaChamadosSvo
            {...dados}
            processandoAcaoId={processandoAcaoId}
            abrirTriagem={abrirTriagem}
            abrirEmissaoOrdem={abrirEmissaoOrdem}
            abrirDetalhes={abrirDetalhes}
            handleEtapaColeta={handleEtapaColeta}
          />
          <FrotaSvo
            viaturas={dados.viaturas}
            processandoAcaoId={processandoAcaoId}
            handleConcluirDesinfeccao={handleConcluirDesinfeccao}
          />
        </div>
      )}

      {modal === "REGISTRO" && (
        <RegistrarChamadoModal
          onClose={fecharModal}
          onConcluido={(mensagem) => {
            dados.limparFiltros();
            concluirFormulario(mensagem);
          }}
        />
      )}
      {!somenteExterno && modal === "TRIAGEM" && selecionado && (
        <TriagemChamadoModal
          key={selecionado.id}
          selecionado={selecionado}
          onClose={fecharModal}
          onConcluido={concluirFormulario}
        />
      )}
      {!somenteExterno && modal === "ORDEM" && selecionado && (
        <OrdemColetaModal
          key={selecionado.id}
          selecionado={selecionado}
          viaturas={dados.viaturas}
          motoristas={dados.motoristas}
          escalasAtuais={dados.escalasAtuais}
          erroRecursos={erroRecursos}
          onClose={fecharModal}
          onConcluido={concluirFormulario}
        />
      )}
      {modal === "DETALHE" && selecionado && (
        <DetalhesChamadoModal
          somenteExterno={somenteExterno}
          viaturas={dados.viaturas}
          motoristas={dados.motoristas}
          onRemanejado={() => concluirFormulario("Recursos remanejados com sucesso.")}
          selecionado={selecionado}
          onClose={fecharModal}
          abrirTriagem={abrirTriagem}
          abrirEmissaoOrdem={abrirEmissaoOrdem}
        />
      )}
    </div>
  );
}
