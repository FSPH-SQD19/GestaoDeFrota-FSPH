import { api } from "./api";
import { respostaDeErro } from "../lib/api";
import { z } from "zod";

export type StatusSolicitacaoExternaSvo =
  | "AGUARDANDO_TRIAGEM"
  | "DEVOLVIDA_PARA_COMPLEMENTACAO"
  | "AGUARDANDO_GESTOR"
  | "APROVADA"
  | "RECUSADA";

export interface HistoricoSolicitacaoExternaSvo {
  statusAnterior?: StatusSolicitacaoExternaSvo | null;
  statusNovo: StatusSolicitacaoExternaSvo;
  justificativa?: string | null;
  autorNome?: string | null;
  criadoEm?: string | null;
}

export interface SolicitacaoExternaSvo {
  id: string;
  protocolo: string;
  status: StatusSolicitacaoExternaSvo;
  nomeSolicitante?: string | null;
  contato?: string | null;
  contatoEmail?: string | null;
  enderecoOcorrencia?: string | null;
  localOcorrencia?: string | null;
  descricao?: string | null;
  relatoTriagem?: string | null;
  justificativa?: string | null;
  chamadoSvoId?: string | null;
  chamadoSvoProtocolo?: string | null;
  criadoEm?: string | null;
  triadaEm?: string | null;
  decididaEm?: string | null;
  historico?: HistoricoSolicitacaoExternaSvo[];
}

export interface PaginaSolicitacoesExternasSvo {
  data: SolicitacaoExternaSvo[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export interface DecisaoGestorInput {
  justificativa?: string;
  chaveIdempotencia?: string;
}

const BASE = "/api/v1/solicitacoes-externas-svo";

const statusSchema = z.enum([
  "AGUARDANDO_TRIAGEM",
  "DEVOLVIDA_PARA_COMPLEMENTACAO",
  "AGUARDANDO_GESTOR",
  "APROVADA",
  "RECUSADA",
]);

const historicoSchema = z
  .object({
    statusAnterior: statusSchema.nullable().optional(),
    statusNovo: statusSchema,
    justificativa: z.string().nullable().optional(),
    autorNome: z.string().nullable().optional(),
    criadoEm: z.string().nullable().optional(),
  })
  .passthrough();

const solicitacaoSchema = z
  .object({
    id: z.string(),
    protocolo: z.string(),
    status: statusSchema,
    nomeSolicitante: z.string().nullable().optional(),
    contato: z.string().nullable().optional(),
    contatoEmail: z.string().nullable().optional(),
    enderecoOcorrencia: z.string().nullable().optional(),
    localOcorrencia: z.string().nullable().optional(),
    descricao: z.string().nullable().optional(),
    relatoTriagem: z.string().nullable().optional(),
    justificativa: z.string().nullable().optional(),
    chamadoSvoId: z.string().nullable().optional(),
    chamadoSvoProtocolo: z.string().nullable().optional(),
    criadoEm: z.string().nullable().optional(),
    triadaEm: z.string().nullable().optional(),
    decididaEm: z.string().nullable().optional(),
    historico: z.array(historicoSchema).optional(),
  })
  .passthrough();

const paginaSchema = z
  .object({
    data: z.array(solicitacaoSchema),
    meta: z.object({
      page: z.number().int().positive(),
      pageSize: z.number().int().positive(),
      total: z.number().int().nonnegative(),
      totalPages: z.number().int().nonnegative(),
    }),
  })
  .passthrough();

export type FilaTriagemSvo = "AGUARDANDO_TRIAGEM" | "AGUARDANDO_COMPLEMENTACAO";
export type DecisaoTriagemSvo = "ENCAMINHAR" | "SOLICITAR_COMPLEMENTACAO" | "RECUSAR";

export async function listarFilaTriagemSvo(
  estado: FilaTriagemSvo,
  page: number,
  signal: AbortSignal,
  pageSize = 10,
): Promise<PaginaSolicitacoesExternasSvo> {
  const { data } = await api.get<unknown>(`${BASE}/triagem`, {
    params: { estado, page, pageSize },
    signal,
  });
  const fila = paginaSchema.safeParse(data);
  if (!fila.success) throw new Error("A resposta da fila não pôde ser lida. Tente atualizar.");
  return fila.data;
}

export async function obterDetalheTriagemSvo(
  id: string,
  signal: AbortSignal,
): Promise<SolicitacaoExternaSvo> {
  const { data } = await api.get<unknown>(`${BASE}/triagem/${encodeURIComponent(id)}`, { signal });
  const detalhe = solicitacaoSchema.safeParse(data);
  if (!detalhe.success || detalhe.data.id !== id) {
    throw new Error("O detalhe da solicitação não pôde ser lido. Tente abrir novamente.");
  }
  return detalhe.data;
}

export async function registrarTriagemSvo(
  id: string,
  decisao: DecisaoTriagemSvo,
  justificativa?: string,
) {
  const { data } = await api.patch<{ mensagem: string }>(
    `${BASE}/${encodeURIComponent(id)}/triagem`,
    {
      decisao,
      justificativa,
    },
  );
  return data.mensagem;
}

export async function listarSolicitacoesExternasSvoGestor(
  page = 1,
  pageSize = 20,
): Promise<PaginaSolicitacoesExternasSvo> {
  try {
    const response = await api.get<unknown>(`${BASE}/gestor?page=${page}&pageSize=${pageSize}`);
    const parsed = paginaSchema.safeParse(response.data);
    if (!parsed.success) {
      throw new Error(
        "Não foi possível interpretar a fila de solicitações externas. Atualize a página e tente novamente.",
      );
    }
    return parsed.data as PaginaSolicitacoesExternasSvo;
  } catch (error) {
    throw new Error(
      respostaDeErro(error, "Não foi possível carregar as solicitações externas para decisão."),
    );
  }
}

async function decidirSolicitacaoExternaSvo(
  id: string,
  decisao: "aprovar" | "recusar",
  dados: DecisaoGestorInput,
) {
  try {
    const { chaveIdempotencia, ...corpo } = dados;
    const response = await api.patch<unknown>(
      `${BASE}/${encodeURIComponent(id)}/${decisao}`,
      corpo,
      {
        headers: chaveIdempotencia ? { "Idempotency-Key": chaveIdempotencia } : undefined,
      },
    );
    if (response.data && typeof response.data === "object")
      return response.data as {
        dados?: SolicitacaoExternaSvo;
        mensagem?: string;
      };
    throw new Error("O back-end confirmou uma resposta inválida da decisão.");
  } catch (error) {
    throw new Error(respostaDeErro(error, "Não foi possível registrar a decisão."));
  }
}

export function aprovarSolicitacaoExternaSvo(
  id: string,
  chaveIdempotencia: string,
  justificativa: string,
) {
  return decidirSolicitacaoExternaSvo(id, "aprovar", { chaveIdempotencia, justificativa });
}

export function recusarSolicitacaoExternaSvo(
  id: string,
  justificativa: string,
  chaveIdempotencia: string,
) {
  return decidirSolicitacaoExternaSvo(id, "recusar", {
    justificativa,
    chaveIdempotencia,
  });
}
