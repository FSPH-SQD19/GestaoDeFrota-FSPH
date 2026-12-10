import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const tx = vi.hoisted(() => ({
  $queryRaw: vi.fn(),
  solicitacaoViagem: { findUnique: vi.fn(), update: vi.fn() },
  motorista: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
  veiculo: { findUniqueOrThrow: vi.fn(), update: vi.fn() },
  execucaoViagem: { create: vi.fn(), update: vi.fn() },
  avariaViagem: { findUnique: vi.fn(), create: vi.fn() },
  avariaHistorico: { create: vi.fn() },
  auditoriaSistema: { create: vi.fn() },
  usuario: { findMany: vi.fn() },
  notificacao: { createMany: vi.fn() },
}));
vi.mock("../../../src/lib/prisma", () => ({
  prisma: { $transaction: async (fn: (client: typeof tx) => unknown) => fn(tx) },
}));
import {
  executarViagem,
  iniciarViagemSchema,
  concluirViagemSchema,
} from "../../../src/service/execucao_s";

const id = "00000000-0000-4000-8000-000000000001";
const fotoOdometro = "data:image/jpeg;base64,AAAA";
const saida = {
  kmInicial: 100,
  checklistSaida: {
    pneus: true,
    documentos: true,
    combustivel: true,
    freiosLuzes: true,
    limpeza: true,
    fotoOdometro,
  },
};
const retorno = {
  kmFinal: 120,
  checklistRetorno: {
    pneusLataria: true,
    estacionadoLocalCorreto: true,
    documentosChaveDevolvidos: true,
    limpezaInterna: true,
    semOcorrencias: true,
    fotoOdometro,
  },
};
const viagem = {
  status: "APROVADA",
  veiculoAlocadoId: id,
  motoristaAlocado: { id, ativo: true, usuarioId: id },
  execucao: null,
};
beforeEach(() => {
  vi.clearAllMocks();
  tx.motorista.findUniqueOrThrow.mockResolvedValue({
    ativo: true,
    usuarioId: id,
    status: "DISPONIVEL",
  });
  tx.solicitacaoViagem.findUnique.mockResolvedValue(viagem);
  tx.veiculo.findUniqueOrThrow.mockResolvedValue({
    ativo: true,
    status: "DISPONIVEL",
    odometroAtual: new Prisma.Decimal(100),
  });
  tx.execucaoViagem.create.mockResolvedValue(saida);
  tx.execucaoViagem.update.mockResolvedValue(retorno);
  tx.avariaViagem.findUnique.mockResolvedValue(null);
  tx.avariaViagem.create.mockResolvedValue({ id: "avaria-1" });
  tx.avariaHistorico.create.mockResolvedValue({});
});
function emTransito() {
  tx.motorista.findUniqueOrThrow.mockResolvedValue({
    ativo: true,
    usuarioId: id,
    status: "OCUPADO",
  });
  tx.veiculo.findUniqueOrThrow.mockResolvedValue({
    ativo: true,
    status: "EM_VIAGEM",
    odometroAtual: new Prisma.Decimal(100),
  });
  tx.solicitacaoViagem.findUnique.mockResolvedValue({
    ...viagem,
    status: "EM_TRANSITO",
    execucao: { kmInicial: new Prisma.Decimal(100), dataHoraFim: null },
  });
}
describe("execução de viagens", () => {
  it("impede novo início pelo fluxo anterior quando o PWA está ativo", async () => {
    vi.stubEnv("DRIVER_PWA_ENABLED", "true");
    await expect(executarViagem(id, id, saida)).rejects.toMatchObject({
      statusCode: 409,
      message: "Use a área do motorista para iniciar ou concluir esta viagem.",
    });
    expect(tx.$queryRaw).not.toHaveBeenCalled();
    expect(tx.execucaoViagem.create).not.toHaveBeenCalled();
    expect(tx.execucaoViagem.update).not.toHaveBeenCalled();
  });
  it("conclui uma viagem iniciada antes da ativação do diário", async () => {
    vi.stubEnv("DRIVER_PWA_ENABLED", "true");
    emTransito();
    await expect(executarViagem(id, id, retorno)).resolves.toMatchObject({ status: "CONCLUIDA" });
  });
  it("impede encerrar uma viagem vinculada ao diário pelo fluxo anterior", async () => {
    vi.stubEnv("DRIVER_PWA_ENABLED", "true");
    tx.solicitacaoViagem.findUnique.mockResolvedValue({
      ...viagem,
      status: "EM_TRANSITO",
      saidaOperacional: { id },
    });
    await expect(executarViagem(id, id, retorno)).rejects.toMatchObject({ statusCode: 409 });
    expect(tx.execucaoViagem.update).not.toHaveBeenCalled();
  });
  it("inicia e registra checklist, horário e status", async () => {
    expect(await executarViagem(id, id, saida)).toMatchObject({ status: "EM_TRANSITO" });
    expect(tx.execucaoViagem.create).toHaveBeenCalledWith({
      data: { ...saida, solicitacaoId: id, dataHoraInicio: expect.any(Date) },
    });
    expect(tx.veiculo.update).toHaveBeenCalledWith({
      where: { id },
      data: { status: "EM_VIAGEM" },
    });
  });
  it.each([100, 120])("conclui com km final %s e libera veículo", async (kmFinal) => {
    emTransito();
    await executarViagem(id, id, { ...retorno, kmFinal });
    expect(tx.veiculo.update).toHaveBeenCalledWith({
      where: { id },
      data: { status: "DISPONIVEL", odometroAtual: kmFinal },
    });
    expect(tx.solicitacaoViagem.update).toHaveBeenCalledWith({
      where: { id },
      data: { status: "CONCLUIDA" },
    });
    expect(tx.execucaoViagem.update).toHaveBeenCalledWith({
      where: { solicitacaoId: id },
      data: { ...retorno, kmFinal, dataHoraFim: expect.any(Date) },
    });
  });
  it("mantém o veículo em manutenção ao concluir", async () => {
    emTransito();
    tx.veiculo.findUniqueOrThrow.mockResolvedValue({
      ativo: true,
      status: "MANUTENCAO",
      odometroAtual: new Prisma.Decimal(100),
    });
    await executarViagem(id, id, retorno);
    expect(tx.veiculo.update).toHaveBeenCalledWith({ where: { id }, data: { odometroAtual: 120 } });
    expect(tx.motorista.update).toHaveBeenCalledWith({
      where: { id },
      data: { status: "DISPONIVEL" },
    });
    expect(tx.auditoriaSistema.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ dadosNovos: { status: "CONCLUIDA", kmFinal: 120 } }),
    });
  });

  it("registra avaria uma única vez e bloqueia o veículo até a avaliação", async () => {
    emTransito();
    tx.execucaoViagem.update.mockResolvedValue({ ...retorno, id: "execucao-1" });
    const retornoComAvaria = {
      ...retorno,
      checklistRetorno: {
        ...retorno.checklistRetorno,
        semOcorrencias: false,
        ocorrencias: "Avaria na porta lateral",
      },
    };

    await executarViagem(id, id, retornoComAvaria);

    expect(tx.avariaViagem.create).toHaveBeenCalledWith({
      data: {
        solicitacaoId: id,
        execucaoId: "execucao-1",
        veiculoId: id,
        registradaPorId: id,
        descricao: "Avaria na porta lateral",
        situacao: "PENDENTE",
      },
    });
    expect(tx.veiculo.update).toHaveBeenCalledWith({
      where: { id },
      data: { odometroAtual: 120, status: "MANUTENCAO" },
    });
    expect(tx.avariaHistorico.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        avariaId: "avaria-1",
        autorId: id,
        situacaoNova: "PENDENTE",
      }),
    });
  });

  it("reaproveita a conclusão e a avaria quando a mesma solicitação é repetida", async () => {
    const dataHoraFim = new Date("2026-11-12T12:00:00.000Z");
    tx.solicitacaoViagem.findUnique.mockResolvedValue({
      ...viagem,
      status: "CONCLUIDA",
      execucao: {
        id: "execucao-1",
        kmInicial: new Prisma.Decimal(100),
        kmFinal: new Prisma.Decimal(120),
        dataHoraFim,
        checklistRetorno: retorno.checklistRetorno,
      },
    });

    const resposta = await executarViagem(id, id, retorno);

    expect(resposta).toMatchObject({ id: "execucao-1", status: "CONCLUIDA" });
    expect(tx.execucaoViagem.update).not.toHaveBeenCalled();
    expect(tx.avariaViagem.create).not.toHaveBeenCalled();
  });

  it("rejeita km final menor sem alterar registros", async () => {
    emTransito();
    await expect(executarViagem(id, id, { ...retorno, kmFinal: 99 })).rejects.toMatchObject({
      statusCode: 422,
    });
    expect(tx.execucaoViagem.update).not.toHaveBeenCalled();
    expect(tx.veiculo.update).not.toHaveBeenCalled();
  });
  it("impede outro motorista de executar a viagem", async () => {
    await expect(executarViagem(id, "outro", saida)).rejects.toMatchObject({ statusCode: 403 });
    expect(tx.execucaoViagem.create).not.toHaveBeenCalled();
  });
  it("impede iniciar duas vezes", async () => {
    emTransito();
    await expect(executarViagem(id, id, saida)).rejects.toMatchObject({ statusCode: 409 });
  });
  it("retorna 404 para viagem inexistente", async () => {
    tx.solicitacaoViagem.findUnique.mockResolvedValue(null);
    await expect(executarViagem(id, id, saida)).rejects.toMatchObject({ statusCode: 404 });
  });
  it("valida odômetro numérico e checklist obrigatório", () => {
    expect(iniciarViagemSchema.safeParse(saida).success).toBe(true);
    expect(iniciarViagemSchema.safeParse({ ...saida, checklistSaida: {} }).success).toBe(false);
    expect(
      concluirViagemSchema.safeParse({
        ...retorno,
        checklistRetorno: { ...retorno.checklistRetorno, fotoOdometro: "" },
      }).success,
    ).toBe(false);
    for (const kmInicial of [-1, Infinity, "100", 0.001]) {
      expect(iniciarViagemSchema.safeParse({ ...saida, kmInicial }).success).toBe(false);
    }
    expect(concluirViagemSchema.safeParse({ kmFinal: 120 }).success).toBe(false);
    expect(iniciarViagemSchema.safeParse({ ...saida, checklistSaida: null }).success).toBe(false);
  });
});

describe("revisão preventiva ao encerrar a viagem", () => {
  it.each([
    [9000, "REVISAO_PREVENTIVA_PROXIMA"],
    [10000, "REVISAO_PREVENTIVA_VENCIDA"],
    [11000, "REVISAO_PREVENTIVA_VENCIDA"],
  ])("notifica a gestão ao retornar com %s km", async (kmFinal, tipo) => {
    emTransito();
    tx.veiculo.findUniqueOrThrow.mockResolvedValue({
      id,
      placa: "ABC1234",
      ativo: true,
      status: "EM_VIAGEM",
      odometroAtual: new Prisma.Decimal(8000),
      kmProximaRevisao: new Prisma.Decimal(10000),
    });
    tx.usuario.findMany.mockResolvedValue([{ id }]);
    tx.notificacao.createMany.mockResolvedValue({ count: 1 });
    await executarViagem(id, id, { ...retorno, kmFinal });
    expect(tx.notificacao.createMany).toHaveBeenCalledWith({
      data: [expect.objectContaining({ tipo, referenciaId: id })],
      skipDuplicates: true,
    });
    expect(tx.veiculo.update).toHaveBeenCalledWith({
      where: { id },
      data: { odometroAtual: kmFinal, status: "DISPONIVEL" },
    });
  });
  it("propaga falha de notificação para impedir a confirmação parcial da transação", async () => {
    emTransito();
    tx.veiculo.findUniqueOrThrow.mockResolvedValue({
      id,
      placa: "ABC1234",
      ativo: true,
      status: "EM_VIAGEM",
      odometroAtual: new Prisma.Decimal(8000),
      kmProximaRevisao: new Prisma.Decimal(10000),
    });
    tx.usuario.findMany.mockResolvedValue([{ id }]);
    tx.notificacao.createMany.mockRejectedValueOnce(new Error("Falha ao notificar"));
    await expect(executarViagem(id, id, { ...retorno, kmFinal: 10000 })).rejects.toThrow(
      "Falha ao notificar",
    );
    expect(tx.solicitacaoViagem.update).not.toHaveBeenCalled();
    expect(tx.auditoriaSistema.create).not.toHaveBeenCalled();
  });
});
