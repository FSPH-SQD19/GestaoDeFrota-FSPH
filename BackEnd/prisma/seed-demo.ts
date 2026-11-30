import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { Prisma, type PrismaClient } from "@prisma/client";
import { hashPassword } from "../src/service/password_s";

const namespace = "frota-demo-v1";
function id(key: string) {
  const hex = createHash("sha256").update(`${namespace}:${key}`).digest("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-5${hex.slice(13, 16)}-8${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}
const accounts = [
  { key: "admin", nome: "Administrador DEMO", perfil: "ADMIN" },
  { key: "gestor", nome: "Gestor DEMO", perfil: "GESTOR" },
  { key: "motorista", nome: "Motorista Administrativo DEMO", perfil: "MOTORISTA" },
  { key: "svo", nome: "Atendente SVO DEMO", perfil: "SVO" },
  { key: "solicitante", nome: "Solicitante DEMO", perfil: "SOLICITANTE" },
  { key: "motorista.svo", nome: "Motorista SVO DEMO", perfil: "MOTORISTA" },
  { key: "motorista.reserva", nome: "Motorista Reserva DEMO", perfil: "MOTORISTA" },
].map((account) => ({
  ...account,
  email: `${account.key}@demo.frota.test`,
  id: id(`usuario:${account.key}`),
}));

export async function popularDemonstracao(prisma: PrismaClient) {
  if (process.env.NODE_ENV === "production")
    throw new Error("O seed de demonstração é exclusivo de desenvolvimento/homologação.");
  const destination = new URL(process.env.DATABASE_URL || "");
  const database = `${destination.hostname}${destination.pathname}`;
  console.log(`Banco de demonstração: ${database}`);
  const totalVeiculos = Number(process.env.SEED_DEMO_VEICULOS ?? "7");
  if (!Number.isInteger(totalVeiculos) || totalVeiculos < 7 || totalVeiculos > 99) {
    throw new Error("SEED_DEMO_VEICULOS deve ser um inteiro entre 7 e 99.");
  }
  const today =
    process.env.SEED_DEMO_DATE ||
    new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
  const anchor = new Date(`${today}T12:00:00-03:00`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(today) ||
    !Number.isFinite(anchor.getTime()) ||
    anchor.toISOString().slice(0, 10) !== today
  )
    throw new Error("SEED_DEMO_DATE inválida; use AAAA-MM-DD.");
  const credentialsPath = resolve(__dirname, "../.runtime/demo-access.json");
  let password: string;
  if (existsSync(credentialsPath)) {
    const previous = JSON.parse(readFileSync(credentialsPath, "utf8")) as {
      banco: string;
      senha: string;
    };
    if (
      previous.banco !== database ||
      typeof previous.senha !== "string" ||
      previous.senha.length < 6
    )
      throw new Error(
        "O arquivo de acessos de demonstração pertence a outro destino ou está inválido.",
      );
    password = previous.senha;
  } else {
    if (
      await prisma.usuario.count({
        where: { email: { in: accounts.map((account) => account.email) } },
      })
    )
      throw new Error(
        "Já há contas DEMO e o arquivo de senhas não está disponível. O seed não redefine senhas existentes.",
      );
    password = randomBytes(12).toString("base64url");
    mkdirSync(resolve(__dirname, "../.runtime"), { recursive: true });
    writeFileSync(
      credentialsPath,
      JSON.stringify(
        {
          banco: database,
          senha: password,
          usuarios: accounts.map(({ email, perfil }) => ({ email, perfil })),
        },
        null,
        2,
      ) + "\n",
      { flag: "wx", mode: 0o600 },
    );
  }
  const hashes = await Promise.all(accounts.map(() => hashPassword(password)));
  const day = (offset: number, hour = 9) => {
    const date = new Date(anchor);
    date.setUTCDate(date.getUTCDate() + offset);
    date.setUTCHours(hour + 3, 0, 0, 0);
    return date;
  };
  const year = Number(today.slice(0, 4));
  const user = (key: string) => id(`usuario:${key}`);
  const vehicle = (index: number) => id(`veiculo:${index}`);
  const driver = (index: number) => id(`motorista:${index}`);
  const vendor = (index: number) => id(`fornecedor:${index}`);

  await prisma.$transaction(
    async (tx) => {
      for (const [index, account] of accounts.entries()) {
        const perfil = await tx.perfil.upsert({
          where: { nome: account.perfil },
          update: {},
          create: { nome: account.perfil, descricao: `Perfil ${account.perfil}` },
        });
        const usuario = await tx.usuario.upsert({
          where: { email: account.email },
          update: {
            senhaHash: hashes[index],
            ativo: true,
          },
          create: {
            id: account.id,
            nome: account.nome,
            email: account.email,
            senhaHash: hashes[index],
          },
        });
        if (usuario.id !== account.id)
          throw new Error(`A conta ${account.email} já existe e não pertence a este seed.`);
        await tx.usuarioPerfil.upsert({
          where: { usuarioId_perfilId: { usuarioId: usuario.id, perfilId: perfil.id } },
          update: {},
          create: { usuarioId: usuario.id, perfilId: perfil.id },
        });
      }
      const vendors = [
        { razaoSocial: "Locadora DEMO", cnpj: "11.222.333/0001-81", tipoServico: "LOCADORA" },
        { razaoSocial: "Oficina DEMO", cnpj: "22.333.444/0001-81", tipoServico: "OFICINA" },
        { razaoSocial: "Posto DEMO", cnpj: "33.444.555/0001-81", tipoServico: "POSTO_PRIME" },
      ];
      for (const [i, data] of vendors.entries())
        await tx.fornecedor.upsert({
          where: { id: vendor(i) },
          update: {},
          create: { id: vendor(i), ...data },
        });
      const vehicles = [
        {
          modelo: "Chevrolet Onix DEMO",
          tipoFrota: "ADMINISTRATIVA",
          status: "EM_VIAGEM",
          odometroAtual: 38400,
        },
        {
          modelo: "Toyota Corolla DEMO",
          tipoFrota: "ADMINISTRATIVA",
          status: "DISPONIVEL",
          odometroAtual: 45000,
        },
        {
          modelo: "Fiat Cronos DEMO",
          tipoFrota: "ADMINISTRATIVA",
          status: "DISPONIVEL",
          odometroAtual: 52000,
        },
        {
          modelo: "Renault Master DEMO",
          tipoFrota: "ADMINISTRATIVA",
          status: "MANUTENCAO",
          odometroAtual: 68000,
        },
        {
          modelo: "Toyota Hilux SVO DEMO",
          tipoFrota: "SVO",
          status: "EM_VIAGEM",
          odometroAtual: 73000,
        },
        {
          modelo: "Chevrolet S10 SVO DEMO",
          tipoFrota: "SVO",
          status: "DESINFECCAO",
          odometroAtual: 61000,
        },
        {
          modelo: "Fiat Toro SVO DEMO",
          tipoFrota: "SVO",
          status: "DISPONIVEL",
          odometroAtual: 29000,
        },
      ];
      while (vehicles.length < totalVeiculos) {
        const numero = vehicles.length + 1;
        vehicles.push({
          modelo: `Veículo adicional DEMO ${numero}`,
          tipoFrota: numero % 2 ? "ADMINISTRATIVA" : "SVO",
          status: "DISPONIVEL",
          odometroAtual: 30000 + numero * 1000,
        });
      }
      for (const [i, data] of vehicles.entries()) {
        const locado = i === 2 || i === 6 || (i >= 7 && i % 2 === 0);
        await tx.veiculo.upsert({
          where: { id: vehicle(i) },
          update: {},
          create: {
            id: vehicle(i),
            placa: i < 7 ? `DMO${i + 1}A0${i + 1}` : `DMO0B${String(i + 1).padStart(2, "0")}`,
            ...data,
            ano: 2021 + (i % 4),
            propriedade: locado ? "LOCADO" : "PROPRIO",
            fornecedorId: locado ? vendor(0) : null,
            capacidadeMaxima: i === 3 ? 12 : 4,
            combustivel: i >= 3 && i <= 5 ? "DIESEL" : "FLEX",
            criadoEm: day(-90),
          },
        });
        await tx.documentoVeiculo.upsert({
          where: { id: id(`documento:${i}`) },
          update: {},
          create: {
            id: id(`documento:${i}`),
            veiculoId: vehicle(i),
            tipoDocumento: "CRLV",
            dataVencimento: day(i === 3 ? -5 : i === 1 ? 10 : i === 6 ? 20 : 60 + i * 15),
            status: i === 3 ? "VENCIDO" : "VIGENTE",
          },
        });
      }
      const drivers = [
        {
          key: "motorista",
          cpf: "00000000001",
          numeroCnh: "90000000001",
          status: "OCUPADO",
          telefone: "(00) 90000-0001",
        },
        {
          key: "motorista.svo",
          cpf: "00000000002",
          numeroCnh: "90000000002",
          status: "OCUPADO",
          telefone: "(00) 90000-0002",
        },
        {
          key: "motorista.reserva",
          cpf: "00000000003",
          numeroCnh: "90000000003",
          status: "DISPONIVEL",
          telefone: "(00) 90000-0003",
        },
      ];
      for (const [i, data] of drivers.entries())
        await tx.motorista.upsert({
          where: { id: driver(i) },
          update: {},
          create: {
            id: driver(i),
            usuarioId: user(data.key),
            cpf: data.cpf,
            numeroCnh: data.numeroCnh,
            status: data.status,
            categoriaCnh: "D",
            validadeCnh: day(i === 2 ? 15 : 730),
            telefone: data.telefone,
          },
        });
      for (const [i, data] of drivers.entries())
        await tx.motorista.updateMany({
          where: { id: driver(i), telefone: null },
          data: { telefone: data.telefone },
        });
      for (const data of drivers)
        await tx.usuario.updateMany({
          where: { id: user(data.key), telefone: null },
          data: { telefone: data.telefone },
        });

      async function nextProtocol(prefixo: string) {
        const counter = await tx.contadorProtocolo.upsert({
          where: { prefixo_ano: { prefixo, ano: year } },
          create: { prefixo, ano: year, ultimoValor: 1 },
          update: { ultimoValor: { increment: 1 } },
        });
        return `${prefixo}-${year}-${String(counter.ultimoValor).padStart(4, "0")}`;
      }
      for (let i = 0; i < 12; i++) {
        const tripId = id(`solicitacao:${i}`);
        if (await tx.solicitacaoViagem.findUnique({ where: { id: tripId }, select: { id: true } }))
          continue;
        const completed = i < 6,
          inProgress = i === 7,
          approved = i === 6,
          refused = i === 11;
        const offset = completed ? -20 + i * 3 : approved ? 1 : inProgress ? 0 : i - 6;
        const vehicleIndex = inProgress ? 0 : i % 2 ? 2 : 1;
        const driverIndex = approved ? 2 : completed && i % 2 ? 2 : 0;
        const assigned = completed || inProgress || approved;
        await tx.solicitacaoViagem.create({
          data: {
            id: tripId,
            protocolo: await nextProtocol("SV"),
            solicitanteId: user("solicitante"),
            setorOrigem: ["LACEN DEMO", "Administrativo DEMO", "SVO DEMO"][i % 3],
            origem: "Sede fictícia DEMO — Aracaju/SE",
            destino: [
              "Unidade fictícia DEMO — São Cristóvão/SE",
              "Laboratório fictício DEMO — Aracaju/SE",
              "Almoxarifado fictício DEMO — Socorro/SE",
            ][i % 3],
            dataHoraPretendida: day(offset),
            dataHoraRetornoPrevista: day(offset, 16),
            quantidadePassageiros: (i % 4) + 1,
            tipoTransporte: i % 3 === 0 ? "MATERIAL_BIOLOGICO" : "PASSAGEIROS",
            urgencia: i === 9 ? "URGENTE" : "NORMAL",
            status: completed
              ? "CONCLUIDA"
              : approved
                ? "APROVADA"
                : inProgress
                  ? "EM_TRANSITO"
                  : refused
                    ? "RECUSADA"
                    : "PENDENTE",
            justificativa: "Dados fictícios de demonstração para validar o fluxo de transporte.",
            observacoes: "DEMO — sem dados operacionais reais.",
            motivoRecusa: refused
              ? "DEMO: transporte solicitado fora do escopo institucional."
              : null,
            veiculoAlocadoId: assigned ? vehicle(vehicleIndex) : null,
            motoristaAlocadoId: assigned ? driver(driverIndex) : null,
            criadoEm: day(offset - 2),
          },
        });
        if (completed || inProgress) {
          const km = inProgress ? 38400 : (vehicleIndex === 2 ? 50000 : 40000) + i * 150;
          await tx.execucaoViagem.create({
            data: {
              id: id(`execucao:${i}`),
              solicitacaoId: tripId,
              dataHoraInicio: day(offset),
              dataHoraFim: completed ? day(offset, 15) : null,
              kmInicial: km,
              kmFinal: completed ? km + 80 + i * 12 : null,
              checklistSaida: { demonstracao: true, pneus: true, documentos: true },
              checklistRetorno: completed
                ? { demonstracao: true, semOcorrencias: true }
                : Prisma.JsonNull,
            },
          });
        }
      }
      for (let i = 0; i < 10; i++)
        await tx.abastecimento.upsert({
          where: { id: id(`abastecimento:${i}`) },
          update: {},
          create: {
            id: id(`abastecimento:${i}`),
            veiculoId: vehicle(i % 2 ? 2 : 1),
            motoristaId: driver(i % 2 ? 2 : 0),
            fornecedorId: vendor(2),
            dataHora: day(-28 + i * 3),
            odometro: (i % 2 ? 50000 : 40000) + i * 100,
            litros: 30 + i * 2,
            valorTotal: new Prisma.Decimal(30 + i * 2).mul("5.90"),
          },
        });
      for (let i = 0; i < 4; i++)
        await tx.manutencao.upsert({
          where: { id: id(`manutencao:${i}`) },
          update: {},
          create: {
            id: id(`manutencao:${i}`),
            veiculoId: vehicle(i === 0 ? 3 : i % 2 ? 1 : 2),
            fornecedorId: vendor(1),
            tipo: i === 0 ? "CORRETIVA" : "PREVENTIVA",
            descricao:
              i === 0
                ? "DEMO: reparo do sistema de freios em andamento."
                : "DEMO: revisão e troca de óleo concluídas.",
            odometroRegistro: i === 0 ? 68000 : i === 3 ? 40100 : i % 2 ? 39500 : 49500,
            custoTotal: i === 0 ? 1800 : 450 + i * 120,
            dataManutencao: day(i === 0 ? -1 : -25 + i * 3),
            status: i === 0 ? "ABERTA" : "CONCLUIDA",
            dataConclusao: i === 0 ? null : day(-24 + i * 3),
          },
        });

      for (let i = 0; i < 7; i++) {
        const callId = id(`chamado:${i}`);
        if (await tx.chamadoSvo.findUnique({ where: { id: callId }, select: { id: true } }))
          continue;
        await tx.chamadoSvo.create({
          data: {
            id: callId,
            criadoEm: day(i === 3 ? 0 : -2, 7),
            numeroProtocolo: await nextProtocol("SVO"),
            atendenteId: user("svo"),
            nomeFalecido: `Pessoa fictícia DEMO ${i + 1}`,
            enderecoOcorrencia: `Endereço fictício DEMO ${i + 1} — Aracaju/SE`,
            relatoOcorrencia: "Cenário inteiramente fictício para demonstração do fluxo SVO.",
            statusTriagem: i < 2 ? "EM_ANALISE" : i === 6 ? "RECUSADO" : "APROVADO",
          },
        });
        if (i >= 3 && i <= 5)
          await tx.ordemColetaSvo.create({
            data: {
              id: id(`ordem:${i}`),
              chamadoId: callId,
              veiculoId: vehicle(i + 1),
              motoristaId: driver(1),
              status: i === 3 ? "EM_DESLOCAMENTO" : "ENTREGUE_SVO",
              dataHoraSaida: day(i === 3 ? 0 : -2, 8),
              dataHoraChegadaLocal: i === 3 ? null : day(-2, 9),
              dataHoraEntregaSvo: i === 3 ? null : day(-2, 10),
              numeroDeclaracaoObito: `DEMO-${year}-${i}`,
            },
          });
      }
      for (let i = 0; i < 2; i++)
        await tx.desinfeccaoSvo.upsert({
          where: { id: id(`desinfeccao:${i}`) },
          update: {},
          create: {
            id: id(`desinfeccao:${i}`),
            veiculoId: vehicle(i + 5),
            responsavelId: user("svo"),
            status: i === 0 ? "EM_ANDAMENTO" : "CONCLUIDA",
            dataHoraInicio: day(i === 0 ? 0 : -2, 10),
            dataHoraConclusao: i === 0 ? null : day(-2, 11),
          },
        });
      await tx.multaInfracao.upsert({
        where: { id: id("multa:1") },
        update: {},
        create: {
          id: id("multa:1"),
          autoInfracao: "DEMO-MULTA-001",
          veiculoId: vehicle(0),
          motoristaId: driver(0),
          dataHora: day(-5, 14),
          gravidade: "MEDIA",
          pontos: 4,
          valor: new Prisma.Decimal("130.16"),
          descricao: "Excesso de velocidade em até 20%",
          local: "Via fictícia DEMO 01 — Aracaju/SE",
          orgaoEmissor: "Órgão municipal DEMO",
          status: "PENDENTE",
          dataVencimento: day(20, 0),
        },
      });
      await tx.multaInfracao.upsert({
        where: { id: id("multa:2") },
        update: {},
        create: {
          id: id("multa:2"),
          autoInfracao: "DEMO-MULTA-002",
          veiculoId: vehicle(1),
          motoristaId: driver(1),
          dataHora: day(-15, 9),
          gravidade: "GRAVE",
          pontos: 5,
          valor: new Prisma.Decimal("195.23"),
          descricao: "Ultrapassagem em linha contínua",
          local: "Rodovia fictícia DEMO 02 — Sergipe",
          orgaoEmissor: "Órgão rodoviário DEMO",
          status: "PAGA",
          dataVencimento: day(-1, 0),
          dataPagamento: day(-2, 16),
        },
      });
      await tx.auditoriaSistema.upsert({
        where: { id: id("auditoria:seed") },
        update: {},
        create: {
          id: id("auditoria:seed"),
          usuarioId: user("admin"),
          acao: "SEED_DEMO",
          tabelaAfetada: "dados_demonstracao",
          dadosNovos: { demonstracao: true, versao: namespace, dataReferencia: today },
          criadoEm: day(0, 12),
        },
      });
      await tx.auditoriaSistema.upsert({
        where: { id: id("auditoria:login") },
        update: {},
        create: {
          id: id("auditoria:login"),
          usuarioId: user("gestor"),
          acao: "LOGIN",
          tabelaAfetada: "usuarios",
          registroId: user("gestor"),
          dadosNovos: {
            email: "gestor@demo.frota.test",
            perfil: "GESTOR",
            senhaHash: hashes[1],
            token: "sessao-jwt-httponly-demo",
          },
          criadoEm: day(0, 12),
        },
      });
    },
    { maxWait: 15_000, timeout: 120_000 },
  );
  console.log(
    `Cenários DEMO verificados: 7 usuários, 5 perfis, 3 motoristas, ${totalVeiculos} veículos previstos, 3 fornecedores, 12 viagens, 10 abastecimentos, 4 manutenções, 2 multas e 7 chamados SVO.`,
  );
  console.log(`Acessos e senha: ${credentialsPath} (ignorado pelo Git).`);
}
