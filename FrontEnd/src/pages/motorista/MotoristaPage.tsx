import React, { useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Eye, Filter, Pencil, Plus, Search, X } from "lucide-react";
import { ModalRegistrarMulta } from "../multas/ModalRegistrarMulta";
import { SecaoMultasMotorista } from "./SecaoMultasMotorista";
import { Badge, Button, Card, Input, Modal, Select, Table } from "../../components/common";
import type { Column } from "../../components/common/Table";
import { useAuth } from "../../contexts/auth";
import { apiRequest } from "../../lib/api";
import {
  categoriasCnh,
  cpfValido,
  formatarCpf,
  motoristaCadastroSchema,
  type Motorista,
} from "./MotoristaRules";

interface MotoristaApi {
  id: string;
  cpf: string;
  numeroCnh: string;
  categoriaCnh: string | null;
  validadeCnh: string;
  ativo: boolean;
  status: string;
  telefone: string | null;
  usuario: { nome: string; email: string } | null;
}

interface FormularioMotorista {
  nome: string;
  email: string;
  senha: string;
  cpf: string;
  numeroCnh: string;
  categoriaCnh: string;
  validadeCnh: string;
  telefone: string;
}

interface FormularioEdicaoMotorista {
  nome: string;
  email: string;
  telefone: string;
  validadeCnh: string;
  ativo: boolean;
}

interface FiltrosMotoristas {
  id: string;
  nome: string;
  validadeCnh: string;
  status: string;
}

const formularioVazio: FormularioMotorista = {
  nome: "",
  email: "",
  senha: "",
  cpf: "",
  numeroCnh: "",
  categoriaCnh: "",
  validadeCnh: "",
  telefone: "",
};

const filtrosVazios: FiltrosMotoristas = {
  id: "",
  nome: "",
  validadeCnh: "",
  status: "",
};

const dataHojeIso = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });

const formatarData = (data: string) =>
  new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" }).format(new Date(`${data}T00:00:00Z`));

const diasAteVencimento = (data: string) => {
  const paraDiaUtc = (dataIso: string) => {
    const partes = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dataIso);
    if (!partes) return Number.NaN;
    return Date.UTC(Number(partes[1]), Number(partes[2]) - 1, Number(partes[3]));
  };

  return (paraDiaUtc(data) - paraDiaUtc(dataHojeIso())) / (1000 * 60 * 60 * 24);
};

const statusLabels: Record<string, string> = {
  DISPONIVEL: "Disponível",
  OCUPADO: "Ocupado",
  EM_VIAGEM: "Em viagem",
  INDISPONIVEL: "Indisponível",
  EM_ROTA: "Em rota",
  INATIVO: "Inativo",
};

const statusVariant: Record<string, "success" | "info" | "warning" | "neutral"> = {
  Disponível: "success",
  Ocupado: "info",
  "Em viagem": "info",
  Indisponível: "warning",
  "Em rota": "info",
  Inativo: "neutral",
};

const statusLabel = (status: string) => statusLabels[status] ?? status.replaceAll("_", " ");

function mapearMotorista(motorista: MotoristaApi): Motorista {
  if (
    !motorista ||
    typeof motorista.id !== "string" ||
    typeof motorista.cpf !== "string" ||
    typeof motorista.numeroCnh !== "string" ||
    typeof motorista.status !== "string" ||
    typeof motorista.ativo !== "boolean" ||
    typeof motorista.validadeCnh !== "string"
  ) {
    throw new Error(
      "Não foi possível carregar os dados do motorista. Atualize a página e tente novamente.",
    );
  }
  const validadeCnh = motorista.validadeCnh.slice(0, 10);
  const data = new Date(`${validadeCnh}T00:00:00Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(validadeCnh) ||
    Number.isNaN(data.getTime()) ||
    data.toISOString().slice(0, 10) !== validadeCnh
  ) {
    throw new Error(
      "Não foi possível carregar a validade da CNH. Atualize a página e tente novamente.",
    );
  }
  return {
    id: motorista.id,
    nome: motorista.usuario?.nome ?? "Usuário sem vínculo",
    cpf: formatarCpf(motorista.cpf),
    numeroCnh: motorista.numeroCnh,
    categoriaCnh: motorista.categoriaCnh ?? "—",
    validadeCnh,
    ativo: motorista.ativo,
    status: statusLabel(motorista.status),
    telefone: motorista.telefone || undefined,
    email: motorista.usuario?.email,
  };
}

export const MotoristasPage: React.FC = () => {
  const { sessionKey } = useAuth();
  const [revisao, setRevisao] = useState(0);
  const [resultado, setResultado] = useState<{
    sessionKey: string | null;
    revisao: number;
    dados: Motorista[] | null;
    erro: string;
  } | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const salvando = useRef(false);
  const [successMessage, setSuccessMessage] = useState("");
  const [hoje] = useState(dataHojeIso);
  const atual =
    resultado?.sessionKey === sessionKey && resultado?.revisao === revisao ? resultado : null;
  const motoristas = useMemo(() => atual?.dados ?? [], [atual]);
  const hasLoadedMotoristas = Boolean(atual?.dados);
  const isLoading = !atual;
  const errorMessage = atual?.erro ?? "";
  const [modalMultaAberto, setModalMultaAberto] = useState(false);
  const [versaoMultas, setVersaoMultas] = useState(0);
  const [veiculosOpcoes, setVeiculosOpcoes] = useState<{ value: string; label: string }[]>([]);

  useEffect(() => {
    if (modalMultaAberto && veiculosOpcoes.length === 0) {
      apiRequest<{ data: { id: string; placa: string; modelo: string }[] }>(
        "/veiculos?pageSize=100",
      )
        .then((res) => {
          if (res?.data) {
            setVeiculosOpcoes(
              res.data.map((v) => ({ value: v.id, label: `${v.placa} - ${v.modelo}` })),
            );
          }
        })
        .catch(() => {});
    }
  }, [modalMultaAberto, veiculosOpcoes.length]);
  const [termoBusca, setTermoBusca] = useState("");
  const [filtros, setFiltros] = useState(filtrosVazios);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [filtroCnhAtencao, setFiltroCnhAtencao] = useState(false);
  const [paginaAtual, setPaginaAtual] = useState(1);
  const ITENS_POR_PAGINA = 10;
  const [motoristaSelecionado, setMotoristaSelecionado] = useState<Motorista | null>(null);
  const [motoristaEmEdicao, setMotoristaEmEdicao] = useState<Motorista | null>(null);
  const [formularioEdicao, setFormularioEdicao] = useState<FormularioEdicaoMotorista>({
    nome: "",
    email: "",
    telefone: "",
    validadeCnh: "",
    ativo: true,
  });
  const [erroEdicao, setErroEdicao] = useState("");
  const [modalCadastroAberto, setModalCadastroAberto] = useState(false);
  const [formulario, setFormulario] = useState(formularioVazio);
  const [cpfTocado, setCpfTocado] = useState(false);
  const [erroCadastro, setErroCadastro] = useState("");

  const recarregarMotoristas = () => setRevisao((valor) => valor + 1);
  useEffect(() => {
    let ativo = true;
    void apiRequest<MotoristaApi[]>("/motoristas", {})
      .then((response) => {
        if (!Array.isArray(response))
          throw new Error(
            "Não foi possível carregar os motoristas. Atualize a página e tente novamente.",
          );
        const dados = response.map(mapearMotorista);
        if (ativo) setResultado({ sessionKey, revisao, dados, erro: "" });
      })
      .catch((error: unknown) => {
        if (ativo)
          setResultado({
            sessionKey,
            revisao,
            dados: null,
            erro:
              error instanceof Error ? error.message : "Não foi possível carregar os motoristas.",
          });
      });
    return () => {
      ativo = false;
    };
  }, [sessionKey, revisao]);

  const atualizarFormulario = <K extends keyof FormularioMotorista>(
    campo: K,
    valor: FormularioMotorista[K],
  ) => {
    setFormulario((atual) => ({ ...atual, [campo]: valor }));
    setErroCadastro("");
  };

  const digitosCpf = formulario.cpf.replace(/\D/g, "");
  const mostrarErroCpf =
    digitosCpf.length > 0 && (cpfTocado || digitosCpf.length === 11) && !cpfValido(formulario.cpf);

  const fecharCadastro = () => {
    if (salvando.current) return;
    setModalCadastroAberto(false);
    setFormulario(formularioVazio);
    setCpfTocado(false);
    setErroCadastro("");
  };

  const cadastrarMotorista = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (salvando.current) return;
    setCpfTocado(true);
    setErroCadastro("");
    const validacao = motoristaCadastroSchema.safeParse(formulario);
    if (!validacao.success) {
      setErroCadastro(validacao.error.issues[0]?.message ?? "Revise os dados do motorista.");
      return;
    }
    salvando.current = true;
    setIsSaving(true);
    setSuccessMessage("");
    try {
      await apiRequest<MotoristaApi>("/motoristas", {
        method: "POST",
        data: validacao.data,
      });
      setModalCadastroAberto(false);
      setFormulario(formularioVazio);
      setCpfTocado(false);
      setTermoBusca("");
      setFiltros(filtrosVazios);
      setFiltroCnhAtencao(false);
      setSuccessMessage("Motorista e conta de acesso cadastrados.");
      recarregarMotoristas();
    } catch (error) {
      setErroCadastro(
        error instanceof Error ? error.message : "Não foi possível cadastrar o motorista.",
      );
    } finally {
      salvando.current = false;
      setIsSaving(false);
    }
  };

  const abrirEdicao = (motorista: Motorista) => {
    setFormularioEdicao({
      nome: motorista.nome === "Usuário sem vínculo" ? "" : motorista.nome,
      email: motorista.email ?? "",
      telefone: motorista.telefone ?? "",
      validadeCnh: motorista.validadeCnh,
      ativo: motorista.ativo,
    });
    setErroEdicao("");
    setMotoristaSelecionado(null);
    setMotoristaEmEdicao(motorista);
  };

  const salvarEdicao = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!motoristaEmEdicao || salvando.current) return;
    if (
      motoristaEmEdicao.email &&
      (!formularioEdicao.nome.trim() || !formularioEdicao.email.trim())
    ) {
      setErroEdicao("Informe o nome e o e-mail da conta vinculada.");
      return;
    }

    const dados: {
      nome?: string;
      email?: string;
      telefone?: string | null;
      validadeCnh?: string;
      ativo?: boolean;
    } = {};
    if (motoristaEmEdicao.email && formularioEdicao.nome.trim() !== motoristaEmEdicao.nome) {
      dados.nome = formularioEdicao.nome.trim();
    }
    if (
      motoristaEmEdicao.email &&
      formularioEdicao.email.trim().toLowerCase() !== motoristaEmEdicao.email.toLowerCase()
    ) {
      dados.email = formularioEdicao.email.trim().toLowerCase();
    }
    const telefone = formularioEdicao.telefone.trim() || null;
    if (telefone !== (motoristaEmEdicao.telefone ?? null)) dados.telefone = telefone;
    if (formularioEdicao.validadeCnh !== motoristaEmEdicao.validadeCnh) {
      dados.validadeCnh = formularioEdicao.validadeCnh;
    }
    if (formularioEdicao.ativo !== motoristaEmEdicao.ativo) {
      dados.ativo = formularioEdicao.ativo;
    }
    if (Object.keys(dados).length === 0) {
      setErroEdicao("Nenhuma alteração foi feita.");
      return;
    }

    salvando.current = true;
    setIsSaving(true);
    setErroEdicao("");
    setSuccessMessage("");
    try {
      await apiRequest<MotoristaApi>(`/motoristas/${encodeURIComponent(motoristaEmEdicao.id)}`, {
        method: "PATCH",
        data: dados,
      });
      setMotoristaEmEdicao(null);
      setSuccessMessage("Motorista e conta de acesso atualizados.");
      recarregarMotoristas();
    } catch (error) {
      setErroEdicao(
        error instanceof Error ? error.message : "Não foi possível atualizar o motorista.",
      );
    } finally {
      salvando.current = false;
      setIsSaving(false);
    }
  };

  const motoristasFiltrados = useMemo(() => {
    const busca = termoBusca.trim().toLocaleLowerCase("pt-BR");

    return motoristas.filter((motorista) => {
      const diasParaVencimento = diasAteVencimento(motorista.validadeCnh);
      const cnhPrecisaAtencao =
        motorista.ativo && diasParaVencimento >= 0 && diasParaVencimento <= 30;
      const correspondeBusca =
        !busca ||
        motorista.id.toLocaleLowerCase("pt-BR").includes(busca) ||
        motorista.nome.toLocaleLowerCase("pt-BR").includes(busca);

      return (
        (!filtroCnhAtencao || cnhPrecisaAtencao) &&
        correspondeBusca &&
        motorista.id
          .toLocaleLowerCase("pt-BR")
          .includes(filtros.id.trim().toLocaleLowerCase("pt-BR")) &&
        motorista.nome
          .toLocaleLowerCase("pt-BR")
          .includes(filtros.nome.trim().toLocaleLowerCase("pt-BR")) &&
        (!filtros.validadeCnh || motorista.validadeCnh === filtros.validadeCnh) &&
        (!filtros.status || motorista.ativo === (filtros.status === "Ativo"))
      );
    });
  }, [filtroCnhAtencao, filtros, motoristas, termoBusca]);

  const ativos = motoristas.filter((motorista) => motorista.ativo).length;
  const motoristasComCnhAtencao = motoristas.filter(
    (motorista) => motorista.ativo && diasAteVencimento(motorista.validadeCnh) <= 30,
  );
  const cnHsVencidas = motoristasComCnhAtencao.filter(
    (motorista) => diasAteVencimento(motorista.validadeCnh) < 0,
  ).length;
  const cnHsVencendo = motoristasComCnhAtencao.length - cnHsVencidas;

  const alternarFiltroCnhAtencao = () => {
    setFiltroCnhAtencao((ativo) => !ativo);
    setTermoBusca("");
    setFiltros(filtrosVazios);
    setPaginaAtual(1);
  };

  const totalPaginas = Math.max(1, Math.ceil(motoristasFiltrados.length / ITENS_POR_PAGINA));
  const paginaSegura = Math.min(paginaAtual, totalPaginas);
  const motoristasPaginados = useMemo(
    () =>
      motoristasFiltrados.slice(
        (paginaSegura - 1) * ITENS_POR_PAGINA,
        paginaSegura * ITENS_POR_PAGINA,
      ),
    [motoristasFiltrados, paginaSegura],
  );

  const colunas: Column<Motorista>[] = [
    {
      header: "ID",
      render: (motorista) => (
        <span
          title={motorista.id}
          className="font-mono text-xs font-semibold text-slate-600 whitespace-nowrap"
        >
          {motorista.id.length > 12 ? `#${motorista.id.slice(0, 8).toUpperCase()}` : motorista.id}
        </span>
      ),
    },
    {
      header: "Nome",
      render: (motorista) => <span className="font-semibold text-slate-900">{motorista.nome}</span>,
    },
    {
      header: "Vencimento da CNH",
      render: (motorista) => {
        const dias = diasAteVencimento(motorista.validadeCnh);
        const vencida = dias < 0;
        const proxima = dias >= 0 && dias <= 30;
        return (
          <div className="flex items-center gap-2 text-xs">
            <span
              className={
                vencida
                  ? "font-mono font-semibold text-rose-700"
                  : proxima
                    ? "font-mono font-semibold text-amber-700"
                    : "font-mono text-slate-700"
              }
            >
              {formatarData(motorista.validadeCnh)}
            </span>
            {(vencida || proxima) && (
              <Badge variant={vencida ? "danger" : "warning"} size="sm">
                {vencida ? "Vencida" : "Próxima"}
              </Badge>
            )}
          </div>
        );
      },
    },
    {
      header: "Status operacional",
      render: (motorista) => (
        <Badge variant={statusVariant[motorista.status] ?? "neutral"} dot size="sm">
          {motorista.status}
        </Badge>
      ),
    },
    {
      header: "Contato",
      render: (motorista) =>
        motorista.telefone ? (
          <a
            href={`tel:${motorista.telefone.replace(/\D/g, "")}`}
            className="font-mono text-xs text-slate-600 hover:text-slate-900"
          >
            {motorista.telefone}
          </a>
        ) : (
          <span className="text-xs text-slate-400">—</span>
        ),
    },
    {
      header: "Cadastro",
      render: (motorista) => (
        <Badge variant={motorista.ativo ? "success" : "neutral"} dot size="sm">
          {motorista.ativo ? "Ativo" : "Inativo"}
        </Badge>
      ),
    },
    {
      header: "Ações",
      className: "w-16 text-right",
      render: (motorista) => (
        <button
          type="button"
          onClick={() => setMotoristaSelecionado(motorista)}
          className="inline-flex items-center justify-center rounded-lg p-1.5 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 cursor-pointer"
          title={`Ver detalhes de ${motorista.nome}`}
          aria-label={`Ver detalhes de ${motorista.nome}`}
        >
          <Eye className="h-4 w-4" />
        </button>
      ),
    },
  ];

  const atualizarFiltro = (campo: keyof FiltrosMotoristas, valor: string) => {
    setFiltros((atuais) => ({ ...atuais, [campo]: valor }));
    setPaginaAtual(1);
  };
  const filtrosAtivos = Object.values(filtros).some(Boolean);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Gestão de Motoristas</h1>
          <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
            Consulte os cadastros e acompanhe a validade das CNHs.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button variant="outline" onClick={() => setModalMultaAberto(true)}>
            Registrar infração
          </Button>
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setErroCadastro("");
              setModalCadastroAberto(true);
            }}
          >
            Novo motorista
          </Button>
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
        >
          <span>{errorMessage}</span>
          <Button variant="outline" size="sm" onClick={recarregarMotoristas}>
            Tentar novamente
          </Button>
        </div>
      )}
      {successMessage && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
        >
          {successMessage}
        </p>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <span className="text-xs font-semibold text-slate-500">Motoristas ativos</span>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-2xl font-bold tabular-nums text-slate-900">
              {hasLoadedMotoristas ? ativos : "—"}
            </span>
            <span className="text-xs text-slate-500">
              de {hasLoadedMotoristas ? motoristas.length : "—"} cadastrados
            </span>
          </div>
        </Card>
        <Card className="p-4">
          <span className="text-xs font-semibold text-slate-500">CNHs vencidas</span>
          <div className="mt-1 text-2xl font-bold tabular-nums text-rose-700">
            {hasLoadedMotoristas ? cnHsVencidas : "—"}
          </div>
        </Card>
        <button
          type="button"
          onClick={alternarFiltroCnhAtencao}
          aria-pressed={filtroCnhAtencao}
          className={`rounded-xl border bg-white p-4 text-left transition-colors hover:border-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 cursor-pointer ${
            filtroCnhAtencao ? "border-slate-900 ring-1 ring-slate-900" : "border-slate-200"
          }`}
        >
          <span className="text-xs font-semibold text-slate-500">CNHs vencendo em até 30 dias</span>
          <div className="mt-1 text-2xl font-bold tabular-nums text-amber-700">
            {hasLoadedMotoristas ? cnHsVencendo : "—"}
          </div>
          <span className="mt-1 block text-xs text-slate-500">
            {filtroCnhAtencao
              ? "Filtro aplicado — clique para limpar"
              : "Clique para filtrar os cadastros"}
          </span>
        </button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="w-full sm:max-w-md">
          <Input
            aria-label="Buscar motorista"
            placeholder="Buscar motorista por ID ou nome..."
            value={termoBusca}
            onChange={(event) => setTermoBusca(event.target.value)}
            leftIcon={<Search className="h-4 w-4 text-slate-400" />}
          />
        </div>
        <Button
          variant={filtrosAtivos ? "secondary" : "outline"}
          leftIcon={<Filter className="h-4 w-4" />}
          rightIcon={filtrosAtivos ? <span className="text-xs font-bold">●</span> : undefined}
          onClick={() => setFiltrosAbertos((abertos) => !abertos)}
          aria-expanded={filtrosAbertos}
        >
          Filtros
        </Button>
      </div>

      {filtrosAbertos && (
        <Card className="p-4">
          <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">Filtrar motoristas</h2>
              <p className="text-xs text-slate-500">
                Refine os resultados pelos dados disponíveis.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFiltrosAbertos(false)}
              className="rounded-md p-1 text-slate-500 hover:bg-slate-100 cursor-pointer"
              aria-label="Fechar filtros"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Input
              label="ID"
              value={filtros.id}
              onChange={(event) => atualizarFiltro("id", event.target.value)}
            />
            <Input
              label="Nome"
              value={filtros.nome}
              onChange={(event) => atualizarFiltro("nome", event.target.value)}
            />
            <Input
              label="Vencimento da CNH"
              type="date"
              value={filtros.validadeCnh}
              onChange={(event) => atualizarFiltro("validadeCnh", event.target.value)}
            />
            <Select
              label="Status do cadastro"
              value={filtros.status}
              onChange={(event) => atualizarFiltro("status", event.target.value)}
              options={[
                { value: "", label: "Todos os status" },
                { value: "Ativo", label: "Ativo" },
                { value: "Inativo", label: "Inativo" },
              ]}
            />
          </div>
          <div className="mt-3 flex justify-end">
            <Button variant="ghost" size="sm" onClick={() => setFiltros(filtrosVazios)}>
              Limpar filtros
            </Button>
          </div>
        </Card>
      )}

      <Table
        columns={colunas}
        data={motoristasPaginados}
        keyExtractor={(motorista) => motorista.id}
        emptyMessage={
          isLoading
            ? "Carregando motoristas..."
            : errorMessage
              ? "Não foi possível carregar os motoristas."
              : "Nenhum motorista encontrado para os filtros atuais."
        }
      />

      {motoristasFiltrados.length > ITENS_POR_PAGINA && (
        <div className="flex flex-col gap-3 pt-1 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <span className="tabular-nums">
            Página <strong className="text-slate-800">{paginaSegura}</strong> de{" "}
            <strong className="text-slate-800">{totalPaginas}</strong> ({motoristasFiltrados.length}{" "}
            motoristas)
          </span>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={paginaSegura <= 1}
              onClick={() => setPaginaAtual((p) => Math.max(1, p - 1))}
              leftIcon={<ChevronLeft className="h-3.5 w-3.5" />}
            >
              Anterior
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={paginaSegura >= totalPaginas}
              onClick={() => setPaginaAtual((p) => Math.min(totalPaginas, p + 1))}
              rightIcon={<ChevronRight className="h-3.5 w-3.5" />}
            >
              Próxima
            </Button>
          </div>
        </div>
      )}

      <Modal
        isOpen={Boolean(motoristaSelecionado)}
        onClose={() => setMotoristaSelecionado(null)}
        title="Dados do motorista"
        size="xl"
        description={motoristaSelecionado ? `Cadastro ${motoristaSelecionado.id}` : undefined}
        footer={
          motoristaSelecionado && (
            <div className="flex w-full justify-between">
              <Button
                variant="outline"
                leftIcon={<Pencil className="h-4 w-4" />}
                onClick={() => abrirEdicao(motoristaSelecionado)}
              >
                Editar cadastro
              </Button>
              <Button variant="ghost" onClick={() => setMotoristaSelecionado(null)}>
                Fechar
              </Button>
            </div>
          )
        }
      >
        {motoristaSelecionado && (
          <div className="space-y-5">
            <div className="flex items-center gap-3 border-b border-slate-200 pb-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-700">
                <span className="font-bold text-sm">
                  {motoristaSelecionado.nome.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="min-w-0">
                <p className="truncate font-bold text-slate-900">{motoristaSelecionado.nome}</p>
                <p className="font-mono text-xs text-slate-500">{motoristaSelecionado.id}</p>
              </div>
            </div>
            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">CPF</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-800">
                  {motoristaSelecionado.cpf}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">Número da CNH</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-800">
                  {motoristaSelecionado.numeroCnh}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">Categoria da CNH</dt>
                <dd className="mt-1 font-semibold text-slate-800">
                  {motoristaSelecionado.categoriaCnh}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">Validade da CNH</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-800">
                  {formatarData(motoristaSelecionado.validadeCnh)}
                </dd>
              </div>
              <div className="min-w-0 sm:col-span-2">
                <dt className="text-xs font-medium text-slate-500">E-mail</dt>
                <dd className="mt-1 break-all text-sm font-semibold text-slate-800">
                  {motoristaSelecionado.email || "Usuário sem vínculo"}
                </dd>
              </div>
              <div className="min-w-0">
                <dt className="text-xs font-medium text-slate-500">Telefone</dt>
                <dd className="mt-1 font-mono text-sm font-semibold text-slate-800">
                  {motoristaSelecionado.telefone || "—"}
                </dd>
              </div>
              <div className="min-w-0 flex flex-wrap gap-4">
                <div>
                  <dt className="text-xs font-medium text-slate-500">Status do cadastro</dt>
                  <dd className="mt-1">
                    <Badge
                      variant={motoristaSelecionado.ativo ? "success" : "neutral"}
                      dot
                      size="sm"
                    >
                      {motoristaSelecionado.ativo ? "Ativo" : "Inativo"}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-slate-500">Status operacional</dt>
                  <dd className="mt-1">
                    <Badge
                      variant={statusVariant[motoristaSelecionado.status] ?? "neutral"}
                      dot
                      size="sm"
                    >
                      {motoristaSelecionado.status}
                    </Badge>
                  </dd>
                </div>
              </div>
            </dl>
            <div className="mt-5 border-t border-slate-200 pt-5">
              <SecaoMultasMotorista
                motoristaId={motoristaSelecionado.id}
                onNovaMultaClick={() => setModalMultaAberto(true)}
                versaoExterno={versaoMultas}
              />
            </div>
          </div>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(motoristaEmEdicao)}
        onClose={() => {
          if (!salvando.current) setMotoristaEmEdicao(null);
        }}
        title="Editar cadastro do motorista"
        description="Os dados de contato e o status da conta vinculada são mantidos em sincronia com a gestão de usuários."
        footer={
          <>
            <Button variant="ghost" onClick={() => setMotoristaEmEdicao(null)} disabled={isSaving}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="formulario-edicao-motorista"
              isLoading={isSaving}
            >
              Salvar alterações
            </Button>
          </>
        }
      >
        {motoristaEmEdicao && (
          <form
            id="formulario-edicao-motorista"
            onSubmit={salvarEdicao}
            className="space-y-4"
            noValidate
          >
            <fieldset disabled={isSaving} className="space-y-4">
              {!motoristaEmEdicao.email && (
                <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  Este cadastro não possui conta vinculada. Nome e e-mail não podem ser alterados
                  por aqui.
                </p>
              )}
              <Input
                label="Nome completo"
                autoComplete="name"
                required={Boolean(motoristaEmEdicao.email)}
                maxLength={150}
                disabled={!motoristaEmEdicao.email}
                value={formularioEdicao.nome}
                onChange={(event) =>
                  setFormularioEdicao({ ...formularioEdicao, nome: event.target.value })
                }
              />
              <Input
                label="E-mail de acesso"
                type="email"
                autoComplete="email"
                required={Boolean(motoristaEmEdicao.email)}
                maxLength={150}
                disabled={!motoristaEmEdicao.email}
                value={formularioEdicao.email}
                onChange={(event) =>
                  setFormularioEdicao({ ...formularioEdicao, email: event.target.value })
                }
              />
              <Input
                label="Telefone para contato"
                type="tel"
                autoComplete="tel"
                maxLength={20}
                value={formularioEdicao.telefone}
                onChange={(event) =>
                  setFormularioEdicao({ ...formularioEdicao, telefone: event.target.value })
                }
              />
              <Input
                label="Validade da CNH"
                type="date"
                required
                value={formularioEdicao.validadeCnh}
                onChange={(event) =>
                  setFormularioEdicao({ ...formularioEdicao, validadeCnh: event.target.value })
                }
              />
              <Select
                label="Status do cadastro"
                value={String(formularioEdicao.ativo)}
                onChange={(event) =>
                  setFormularioEdicao({
                    ...formularioEdicao,
                    ativo: event.target.value === "true",
                  })
                }
                options={[
                  { value: "true", label: "Ativo" },
                  { value: "false", label: "Inativo" },
                ]}
              />
            </fieldset>
            {erroEdicao && (
              <p role="alert" className="text-sm font-medium text-rose-700">
                {erroEdicao}
              </p>
            )}
          </form>
        )}
      </Modal>

      <Modal
        isOpen={modalCadastroAberto}
        onClose={fecharCadastro}
        title="Cadastrar motorista"
        description="Cadastre os dados da CNH e a conta de acesso do motorista."
        footer={
          <>
            <Button variant="ghost" onClick={fecharCadastro} disabled={isSaving}>
              Cancelar
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="formulario-novo-motorista"
              isLoading={isSaving}
            >
              Salvar
            </Button>
          </>
        }
      >
        <form
          id="formulario-novo-motorista"
          onSubmit={cadastrarMotorista}
          className="space-y-4"
          noValidate
        >
          <fieldset disabled={isSaving} className="space-y-4">
            <Input
              label="Nome completo"
              autoComplete="name"
              required
              maxLength={150}
              value={formulario.nome}
              onChange={(e) => atualizarFormulario("nome", e.target.value)}
            />
            <Input
              label="E-mail de acesso"
              type="email"
              autoComplete="email"
              required
              maxLength={150}
              value={formulario.email}
              onChange={(e) => atualizarFormulario("email", e.target.value)}
            />
            <Input
              label="Senha inicial"
              type="password"
              autoComplete="new-password"
              required
              minLength={6}
              value={formulario.senha}
              onChange={(e) => atualizarFormulario("senha", e.target.value)}
            />
            <Input
              label="CPF"
              inputMode="numeric"
              autoComplete="off"
              placeholder="000.000.000-00"
              required
              value={formulario.cpf}
              error={mostrarErroCpf ? "CPF inválido" : undefined}
              onBlur={() => setCpfTocado(true)}
              onChange={(event) => atualizarFormulario("cpf", formatarCpf(event.target.value))}
            />
            <Input
              label="Número da CNH"
              maxLength={11}
              required
              value={formulario.numeroCnh}
              onChange={(event) => atualizarFormulario("numeroCnh", event.target.value)}
            />
            <Select
              label="Categoria da CNH"
              required
              value={formulario.categoriaCnh}
              onChange={(event) => atualizarFormulario("categoriaCnh", event.target.value)}
              placeholder="Selecione uma categoria"
              options={categoriasCnh.map((categoria) => ({ value: categoria, label: categoria }))}
            />
            <Input
              label="Validade da CNH"
              type="date"
              required
              min={hoje}
              value={formulario.validadeCnh}
              onChange={(event) => atualizarFormulario("validadeCnh", event.target.value)}
            />
            <Input
              label="Telefone para contato"
              required
              type="tel"
              autoComplete="tel"
              maxLength={20}
              value={formulario.telefone}
              onChange={(event) => atualizarFormulario("telefone", event.target.value)}
            />
          </fieldset>
          {erroCadastro && (
            <p role="alert" className="text-sm font-medium text-rose-700">
              {erroCadastro}
            </p>
          )}
        </form>
      </Modal>

      <ModalRegistrarMulta
        isOpen={modalMultaAberto}
        onClose={() => setModalMultaAberto(false)}
        onSuccess={() => {
          setSuccessMessage("Infração/multa registrada com sucesso.");
          setVersaoMultas((v) => v + 1);
          setModalMultaAberto(false);
        }}
        veiculos={veiculosOpcoes}
        motoristas={motoristas.map((m) => ({
          value: m.id,
          label: `${m.nome} (CNH: ${m.numeroCnh})`,
        }))}
        motoristaIdPadrao={motoristaSelecionado?.id}
      />
    </div>
  );
};
