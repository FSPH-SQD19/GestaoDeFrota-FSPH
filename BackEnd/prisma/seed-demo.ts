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

function gerarCpfValido(indice: number): string {
  const base = String(100000000 + (indice + 1) * 13579).slice(0, 9);
  const calc = (str: string, peso: number) => {
    const soma = [...str].reduce((acc, d, i) => acc + Number(d) * (peso - i), 0);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  const d1 = calc(base, 10);
  const d2 = calc(`${base}${d1}`, 11);
  return `${base}${d1}${d2}`;
}

// Lista oficial de 16 motoristas enviada pela FSPH (FSPH - FROTA(MOTORISTAS).csv)
const MOTORISTAS_FSPH = [
  {
    key: "motorista",
    nome: "FABIO DE ARAUJO",
    numeroCnh: "02260651632",
    validadeCnh: "2031-11-06",
    categoriaCnh: "D",
    grupo: "Administrativo",
    status: "OCUPADO",
    setor: "Frota Administrativa",
  },
  {
    key: "motorista.svo",
    nome: "RONEI BATISTA DA SILVA",
    numeroCnh: "03159224511",
    validadeCnh: "2033-05-13",
    categoriaCnh: "AD",
    grupo: "SVO",
    status: "OCUPADO",
    setor: "SVO",
  },
  {
    key: "motorista.reserva",
    nome: "CHARLES LEAL SOUZA",
    numeroCnh: "03553322939",
    validadeCnh: "2034-08-17",
    categoriaCnh: "AB",
    grupo: "Ambos",
    status: "DISPONIVEL",
    setor: "Frota / SVO",
  },
  {
    key: "conrado.souza",
    nome: "CONRADO MARQUES DE SOUZA NETO",
    numeroCnh: "03384969094",
    validadeCnh: "2034-11-24",
    categoriaCnh: "B",
    grupo: "Ambos",
    status: "DISPONIVEL",
    setor: "Frota / SVO",
  },
  {
    key: "jose.hildegars",
    nome: "JOSE HILDEGARS SERAFIM AZEVEDO",
    numeroCnh: "02772630594",
    validadeCnh: "2034-01-23",
    categoriaCnh: "D",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "jose.leandro",
    nome: "JOSE LEANDRO DOS SANTOS FILHO",
    numeroCnh: "00589957723",
    validadeCnh: "2027-04-26",
    categoriaCnh: "AD",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "jurandyr.mansur",
    nome: "JURANDYR ALEXANDRE MANSUR CAVALCANTE",
    numeroCnh: "01737023786",
    validadeCnh: "2031-07-14",
    categoriaCnh: "D",
    grupo: "Ambos",
    status: "DISPONIVEL",
    setor: "Frota / SVO",
  },
  {
    key: "laudelino.lima",
    nome: "LAUDELINO SANTOS LIMA",
    numeroCnh: "00036814973",
    validadeCnh: "2028-11-05",
    categoriaCnh: "AD",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "marcio.rodrigues",
    nome: "MARCIO ROBERTO DE JESUS RODRIGUES",
    numeroCnh: "03950402604",
    validadeCnh: "2032-01-01",
    categoriaCnh: "AB",
    grupo: "Ambos",
    status: "DISPONIVEL",
    setor: "Frota / SVO",
  },
  {
    key: "max.barbosa",
    nome: "MAX ALMEIDA BARBOSA",
    numeroCnh: "02663914047",
    validadeCnh: "2032-10-22",
    categoriaCnh: "D",
    grupo: "Ambos",
    status: "DISPONIVEL",
    setor: "Frota / SVO",
  },
  {
    key: "rafael.jesus",
    nome: "RAFAEL EZEQUIAS SILVA DE JESUS",
    numeroCnh: "08100046518",
    validadeCnh: "2031-01-12",
    categoriaCnh: "AB",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "sidcley.santos",
    nome: "SIDCLEY BRITO SANTOS",
    numeroCnh: "00681553268",
    validadeCnh: "2032-04-08",
    categoriaCnh: "AD",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "silvano.lima",
    nome: "SILVANO VASCONCELOS LIMA",
    numeroCnh: "00240237774",
    validadeCnh: "2032-06-27",
    categoriaCnh: "AB",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "washington.santos",
    nome: "WASHINGTON EVANGELISTA SANTOS",
    numeroCnh: "02127813569",
    validadeCnh: "2027-01-02",
    categoriaCnh: "AD",
    grupo: "SVO",
    status: "DISPONIVEL",
    setor: "SVO",
  },
  {
    key: "washington.gama",
    nome: "WASHINGTON LUIZ GAMA",
    numeroCnh: "00345310962",
    validadeCnh: "2027-03-10",
    categoriaCnh: "AD",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
  {
    key: "willams.lisboa",
    nome: "WILLAMS SANTOS LISBOA",
    numeroCnh: "05086247531",
    validadeCnh: "2035-12-20",
    categoriaCnh: "D",
    grupo: "Administrativo",
    status: "DISPONIVEL",
    setor: "Frota Administrativa",
  },
] as const;

// Lista oficial de veículos enviada pela FSPH (FSPH - FROTA(CARROS).csv)
// Os 7 primeiros ocupam os slots principais (vehicle(0)..vehicle(6)) usados pelas viagens, manutenções e ordens SVO do seed.
const VEICULOS_FSPH: Array<{
  placa: string;
  modelo: string;
  tanqueLitros: number;
  tipoFrota: "ADMINISTRATIVA" | "SVO";
  status: "DISPONIVEL" | "EM_VIAGEM" | "MANUTENCAO" | "DESINFECCAO";
  ativo: boolean;
  capacidadeMaxima: number;
  odometroAtual: number;
  combustivel: "FLEX" | "DIESEL" | "GASOLINA";
}> = [
  // Slots 0..3: Frota Administrativa Principal
  {
    placa: "QMJ9B91",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "EM_VIAGEM",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 38400,
    combustivel: "FLEX",
  },
  {
    placa: "TOB7B84",
    modelo: "TORO",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 45000,
    combustivel: "DIESEL",
  },
  {
    placa: "TOB4G29",
    modelo: "CRONOS",
    tanqueLitros: 50,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 52000,
    combustivel: "FLEX",
  },
  {
    placa: "TNX9H98",
    modelo: "TRANSIT",
    tanqueLitros: 71,
    tipoFrota: "ADMINISTRATIVA",
    status: "MANUTENCAO",
    ativo: true,
    capacidadeMaxima: 14,
    odometroAtual: 68000,
    combustivel: "DIESEL",
  },
  // Slots 4..6: Frota Exclusiva SVO Principal (capacidadeMaxima = 4 urnas para operação SVO)
  {
    placa: "SDJ0I69",
    modelo: "HILLUX CSLSTM4FD",
    tanqueLitros: 80,
    tipoFrota: "SVO",
    status: "EM_VIAGEM",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 73000,
    combustivel: "DIESEL",
  },
  {
    placa: "QMG8486",
    modelo: "S10",
    tanqueLitros: 76,
    tipoFrota: "SVO",
    status: "DESINFECCAO",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 61000,
    combustivel: "DIESEL",
  },
  {
    placa: "NVL0615",
    modelo: "FIAT DUCATO",
    tanqueLitros: 80,
    tipoFrota: "SVO",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 29000,
    combustivel: "DIESEL",
  },
  // Demais veículos ATIVOS da planilha FSPH
  {
    placa: "SCY7I49",
    modelo: "HILLUX CSLSTM4FD",
    tanqueLitros: 80,
    tipoFrota: "SVO",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 34200,
    combustivel: "DIESEL",
  },
  {
    placa: "TOB8A63",
    modelo: "TORO",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 41200,
    combustivel: "DIESEL",
  },
  {
    placa: "RRA3D37",
    modelo: "CRONOS",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 36500,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ9B94",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 28900,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ9B95",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 31400,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ9B96",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 27800,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ9B97",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 33100,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ9C02",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 29750,
    combustivel: "FLEX",
  },
  {
    placa: "QWH9G90",
    modelo: "RANGER",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: true,
    capacidadeMaxima: 4,
    odometroAtual: 54300,
    combustivel: "DIESEL",
  },
  // Veículos e equipamentos INATIVOS / apoio da planilha FSPH
  {
    placa: "QMG8476",
    modelo: "S10",
    tanqueLitros: 76,
    tipoFrota: "SVO",
    status: "MANUTENCAO",
    ativo: false,
    capacidadeMaxima: 2,
    odometroAtual: 89400,
    combustivel: "DIESEL",
  },
  {
    placa: "SDE6A29",
    modelo: "HILLUX CSLSTM4FD",
    tanqueLitros: 80,
    tipoFrota: "SVO",
    status: "MANUTENCAO",
    ativo: false,
    capacidadeMaxima: 2,
    odometroAtual: 78200,
    combustivel: "DIESEL",
  },
  {
    placa: "QMO3A32",
    modelo: "DUCATO",
    tanqueLitros: 90,
    tipoFrota: "ADMINISTRATIVA",
    status: "MANUTENCAO",
    ativo: false,
    capacidadeMaxima: 15,
    odometroAtual: 95100,
    combustivel: "DIESEL",
  },
  {
    placa: "RRF4G62",
    modelo: "TORO VOLCAN AT9 4X4",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 62000,
    combustivel: "DIESEL",
  },
  {
    placa: "QMJ7A12",
    modelo: "CRONOS DRIVE",
    tanqueLitros: 48,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 58300,
    combustivel: "FLEX",
  },
  {
    placa: "RRF4G53",
    modelo: "TORO VOLCAN AT9 4X4",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 64100,
    combustivel: "DIESEL",
  },
  {
    placa: "RRF4G57",
    modelo: "TORO VOLCAN AT9 4X4",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 61800,
    combustivel: "DIESEL",
  },
  {
    placa: "QMO5H32",
    modelo: "COMPASS LONGITUDE",
    tanqueLitros: 60,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 49200,
    combustivel: "FLEX",
  },
  {
    placa: "RRB7C10",
    modelo: "RAMPAGE LARAMIE DS",
    tanqueLitros: 80,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 18500,
    combustivel: "DIESEL",
  },
  {
    placa: "QMO5B02",
    modelo: "COROLLA",
    tanqueLitros: 50,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 71400,
    combustivel: "FLEX",
  },
  {
    placa: "QMJ0520",
    modelo: "COROLLA GLI",
    tanqueLitros: 60,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 82600,
    combustivel: "FLEX",
  },
  {
    placa: "RQY6F02",
    modelo: "GOL MPI",
    tanqueLitros: 55,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 4,
    odometroAtual: 91200,
    combustivel: "FLEX",
  },
  {
    placa: "COR0306",
    modelo: "CORINGA",
    tanqueLitros: 100,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "DIESEL",
  },
  {
    placa: "COR0307",
    modelo: "CORINGA",
    tanqueLitros: 100,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "DIESEL",
  },
  {
    placa: "COR0393",
    modelo: "CORINGA",
    tanqueLitros: 100,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "DIESEL",
  },
  {
    placa: "COR0519",
    modelo: "CORINGA",
    tanqueLitros: 100,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "DIESEL",
  },
  {
    placa: "GER2002",
    modelo: "GERADOR (400L)",
    tanqueLitros: 400,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "DIESEL",
  },
  {
    placa: "ROC0004",
    modelo: "ROCADEIRA FS220 (20L)",
    tanqueLitros: 20,
    tipoFrota: "ADMINISTRATIVA",
    status: "DISPONIVEL",
    ativo: false,
    capacidadeMaxima: 1,
    odometroAtual: 0,
    combustivel: "GASOLINA",
  },
];

const accounts = [
  { key: "admin", nome: "Administrador FSPH", perfil: "ADMIN", setor: "TI / Governança FSPH" },
  {
    key: "gestor",
    nome: "Vitor — Gestor de Frota FSPH",
    perfil: "GESTOR",
    setor: "Gestão de Frota",
  },
  { key: "svo", nome: "Atendente Plantão SVO", perfil: "SVO", setor: "SVO" },
  {
    key: "solicitante",
    nome: "Solicitante HEMOSE / LACEN",
    perfil: "SOLICITANTE",
    setor: "HEMOSE",
  },
  ...MOTORISTAS_FSPH.map((m) => ({
    key: m.key,
    nome: m.nome,
    perfil: "MOTORISTA" as const,
    setor: m.setor,
  })),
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
  const totalVeiculos = Number(process.env.SEED_DEMO_VEICULOS ?? String(VEICULOS_FSPH.length));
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
  const passwordHash = await hashPassword(password);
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
      for (const account of accounts) {
        const perfil = await tx.perfil.upsert({
          where: { nome: account.perfil },
          update: {},
          create: { nome: account.perfil, descricao: `Perfil ${account.perfil}` },
        });
        const usuario = await tx.usuario.upsert({
          where: { email: account.email },
          update: {
            nome: account.nome,
            senhaHash: passwordHash,
            setor: account.setor,
            ativo: true,
          },
          create: {
            id: account.id,
            nome: account.nome,
            email: account.email,
            senhaHash: passwordHash,
            setor: account.setor,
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
        {
          razaoSocial: "Locadora FSPH / Sergipe",
          cnpj: "11.222.333/0001-81",
          tipoServico: "LOCADORA",
        },
        {
          razaoSocial: "Oficina Credenciada FSPH",
          cnpj: "22.333.444/0001-81",
          tipoServico: "OFICINA",
        },
        {
          razaoSocial: "Rede Cartão Prime Combustíveis",
          cnpj: "33.444.555/0001-81",
          tipoServico: "POSTO_PRIME",
        },
      ];
      for (const [i, data] of vendors.entries())
        await tx.fornecedor.upsert({
          where: { id: vendor(i) },
          update: { razaoSocial: data.razaoSocial, tipoServico: data.tipoServico, ativo: true },
          create: { id: vendor(i), ...data },
        });

      const vehicles = VEICULOS_FSPH.slice(0, totalVeiculos);
      for (const [i, data] of vehicles.entries()) {
        const locado = i === 2 || i === 6 || (i >= 8 && i <= 14);
        const modeloComTanque = data.modelo.includes("L)")
          ? data.modelo
          : `${data.modelo} (${data.tanqueLitros}L)`;
        await tx.veiculo.upsert({
          where: { id: vehicle(i) },
          update: {
            placa: data.placa,
            modelo: modeloComTanque,
            tipoFrota: data.tipoFrota,
            status: data.status,
            ativo: data.ativo,
            odometroAtual: data.odometroAtual,
            capacidadeMaxima: data.capacidadeMaxima,
            combustivel: data.combustivel,
            propriedade: locado ? "LOCADO" : "PROPRIO",
            fornecedorId: locado ? vendor(0) : null,
          },
          create: {
            id: vehicle(i),
            placa: data.placa,
            modelo: modeloComTanque,
            tipoFrota: data.tipoFrota,
            status: data.status,
            ativo: data.ativo,
            odometroAtual: data.odometroAtual,
            ano: 2021 + (i % 4),
            propriedade: locado ? "LOCADO" : "PROPRIO",
            fornecedorId: locado ? vendor(0) : null,
            capacidadeMaxima: data.capacidadeMaxima,
            combustivel: data.combustivel,
            criadoEm: day(-90),
          },
        });
        await tx.documentoVeiculo.upsert({
          where: { id: id(`documento:${i}`) },
          update: {
            dataVencimento: day(i === 3 ? -5 : i === 1 ? 10 : i === 6 ? 20 : 60 + i * 5),
            status: i === 3 ? "VENCIDO" : "VIGENTE",
          },
          create: {
            id: id(`documento:${i}`),
            veiculoId: vehicle(i),
            tipoDocumento: "CRLV",
            dataVencimento: day(i === 3 ? -5 : i === 1 ? 10 : i === 6 ? 20 : 60 + i * 5),
            status: i === 3 ? "VENCIDO" : "VIGENTE",
          },
        });
      }

      for (const [i, data] of MOTORISTAS_FSPH.entries()) {
        const cpf = gerarCpfValido(i);
        const telefone = `(79) 99900-${String(1001 + i).slice(-4)}`;
        const validade = new Date(`${data.validadeCnh}T00:00:00.000Z`);
        await tx.motorista.upsert({
          where: { id: driver(i) },
          update: {
            usuarioId: user(data.key),
            cpf,
            numeroCnh: data.numeroCnh,
            categoriaCnh: data.categoriaCnh,
            validadeCnh: validade,
            status: data.status,
            telefone,
            ativo: true,
          },
          create: {
            id: driver(i),
            usuarioId: user(data.key),
            cpf,
            numeroCnh: data.numeroCnh,
            status: data.status,
            categoriaCnh: data.categoriaCnh,
            validadeCnh: validade,
            telefone,
          },
        });
        await tx.usuario.updateMany({
          where: { id: user(data.key) },
          data: { telefone, nome: data.nome, setor: data.setor },
        });
      }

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
        const driverIndex = approved ? 2 : completed && i % 2 ? 4 : 0;
        const assigned = completed || inProgress || approved;
        await tx.solicitacaoViagem.create({
          data: {
            id: tripId,
            protocolo: await nextProtocol("SV"),
            solicitanteId: user("solicitante"),
            setorOrigem: ["HEMOSE", "LACEN", "Diretoria FSPH"][i % 3],
            origem: "Sede FSPH / HEMOSE — Aracaju/SE",
            destino: [
              "Hospital Regional — Lagarto/SE",
              "LACEN Laboratório Central — Aracaju/SE",
              "Unidade de Coleta Externa — Itabaiana/SE",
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
            justificativa:
              "Transporte institucional de insumos biológicos e equipe técnica da FSPH.",
            observacoes: "Operação institucional FSPH.",
            motivoRecusa: refused
              ? "Transporte solicitado fora da janela operacional do turno."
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
          update: {
            odometro: (i % 2 ? 50000 : 37200) + i * 100,
          },
          create: {
            id: id(`abastecimento:${i}`),
            veiculoId: vehicle(i % 2 ? 2 : 1),
            motoristaId: driver(i % 2 ? 2 : 0),
            fornecedorId: vendor(2),
            dataHora: day(-28 + i * 3),
            odometro: (i % 2 ? 50000 : 37200) + i * 100,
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
                ? "Reparo do sistema de freios e revisão da Transit TNX9H98."
                : "Revisão preventiva e troca de óleo concluídas.",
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
            nomeFalecido: `Paciente SVO ${i + 1}`,
            enderecoOcorrencia: `Unidade de Saúde / Residência ${i + 1} — Aracaju/SE`,
            relatoOcorrencia: "Óbito natural sem sinais de violência para verificação no SVO.",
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
              numeroDeclaracaoObito: `DO-${year}-${i}`,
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
          autoInfracao: "AIT-FSPH-001",
          veiculoId: vehicle(0),
          motoristaId: driver(0),
          dataHora: day(-5, 14),
          gravidade: "MEDIA",
          pontos: 4,
          valor: new Prisma.Decimal("130.16"),
          descricao: "Excesso de velocidade em até 20%",
          local: "Av. Tancredo Neves — Aracaju/SE",
          orgaoEmissor: "SMTT Aracaju",
          status: "PENDENTE",
          dataVencimento: day(20, 0),
        },
      });
      await tx.multaInfracao.upsert({
        where: { id: id("multa:2") },
        update: {},
        create: {
          id: id("multa:2"),
          autoInfracao: "AIT-FSPH-002",
          veiculoId: vehicle(1),
          motoristaId: driver(1),
          dataHora: day(-15, 9),
          gravidade: "GRAVE",
          pontos: 5,
          valor: new Prisma.Decimal("195.23"),
          descricao: "Ultrapassagem em linha contínua",
          local: "BR-101 — Sergipe",
          orgaoEmissor: "PRF Sergipe",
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
            senhaHash: passwordHash,
            token: "sessao-jwt-httponly-demo",
          },
          criadoEm: day(0, 12),
        },
      });

      // Sincroniza tarefas e saídas operacionais ativas do PWA para Fábio (Frota Adm) e Ronei (SVO)
      const checklistPadrao = {
        pneus: true,
        iluminacao: true,
        freios: true,
        limpadores: true,
        nivelCombustivel: true,
        documentacao: true,
      };
      await tx.solicitacaoViagem.updateMany({
        where: { id: id("solicitacao:6") },
        data: {
          status: "APROVADA",
          motoristaAlocadoId: driver(0),
          veiculoAlocadoId: vehicle(1),
          origem: "Sede FSPH / HEMOSE — Aracaju/SE",
          destino: "Hospital Regional — Lagarto/SE",
          origemCoordenadas: [-37.0731, -10.9472],
          destinoCoordenadas: [-37.65, -10.9167],
        },
      });
      await tx.solicitacaoViagem.updateMany({
        where: { id: id("solicitacao:7") },
        data: {
          status: "EM_TRANSITO",
          motoristaAlocadoId: driver(0),
          veiculoAlocadoId: vehicle(0),
          origem: "Sede FSPH / HEMOSE — Aracaju/SE",
          destino: "LACEN Laboratório Central — Aracaju/SE",
          origemCoordenadas: [-37.0731, -10.9472],
          destinoCoordenadas: [-37.0558, -10.9161],
        },
      });
      const pontosAdm = [
        {
          id: "origem",
          nome: "Sede FSPH / HEMOSE — Aracaju/SE",
          coordenadas: [-37.0731, -10.9472],
        },
        {
          id: "destino",
          nome: "LACEN Laboratório Central — Aracaju/SE",
          coordenadas: [-37.0558, -10.9161],
        },
      ];
      await tx.saidaOperacional.upsert({
        where: { id: id("saida:adm:7") },
        update: {
          status: "EM_ANDAMENTO",
          motoristaId: driver(0),
          veiculoId: vehicle(0),
          solicitacaoId: id("solicitacao:7"),
          kmInicial: 38400,
          kmFinal: null,
          fim: null,
          pontos: pontosAdm,
        },
        create: {
          id: id("saida:adm:7"),
          tipo: "ADMINISTRATIVA",
          status: "EM_ANDAMENTO",
          motoristaId: driver(0),
          veiculoId: vehicle(0),
          solicitacaoId: id("solicitacao:7"),
          kmInicial: 38400,
          checklistSaida: checklistPadrao,
          pontos: pontosAdm,
        },
      });

      const chamadoSvoAtivoId = id("chamado:3");
      const ordemSvoAtivaId = id("ordem:3");
      await tx.$executeRaw`
        UPDATE chamados_svo
        SET localizacao_geo = ST_SetSRID(ST_MakePoint(-37.065, -10.915), 4326),
            endereco_ocorrencia = 'Unidade de Saúde / Residência 4 — Aracaju/SE'
        WHERE id = ${chamadoSvoAtivoId}::uuid
      `;
      await tx.ordemColetaSvo.updateMany({
        where: { id: ordemSvoAtivaId },
        data: {
          status: "EM_DESLOCAMENTO",
          motoristaId: driver(1),
          veiculoId: vehicle(4),
          baseCoordenadas: [-37.0731, -10.9472],
          dataHoraChegadaLocal: null,
          dataHoraEntregaSvo: null,
        },
      });
      const saidasAntigasSvo = await tx.saidaOperacional.findMany({
        where: {
          motoristaId: driver(1),
          id: { not: id("saida:svo:3") },
        },
        select: { id: true },
      });
      if (saidasAntigasSvo.length > 0) {
        const idsAntigos = saidasAntigasSvo.map((s) => s.id);
        await tx.saidaOrdem.deleteMany({ where: { saidaId: { in: idsAntigos } } });
        await tx.comandoSaida.deleteMany({ where: { saidaId: { in: idsAntigos } } });
        await tx.posicaoSaida.deleteMany({ where: { saidaId: { in: idsAntigos } } });
        await tx.saidaOperacional.deleteMany({ where: { id: { in: idsAntigos } } });
      }
      await tx.comandoSaida.deleteMany({
        where: { saidaId: { in: [id("saida:adm:7"), id("saida:svo:3")] } },
      });
      const pontosSvo = [
        {
          id: ordemSvoAtivaId,
          nome: "Unidade de Saúde / Residência 4 — Aracaju/SE",
          coordenadas: [-37.065, -10.915],
        },
        {
          id: "base",
          nome: "Retorno à base SVO — Aracaju/SE",
          coordenadas: [-37.0731, -10.9472],
        },
      ];
      await tx.saidaOperacional.upsert({
        where: { id: id("saida:svo:3") },
        update: {
          status: "EM_ANDAMENTO",
          motoristaId: driver(1),
          veiculoId: vehicle(4),
          kmInicial: 73000,
          kmFinal: null,
          fim: null,
          pontos: pontosSvo,
        },
        create: {
          id: id("saida:svo:3"),
          tipo: "SVO",
          status: "EM_ANDAMENTO",
          motoristaId: driver(1),
          veiculoId: vehicle(4),
          kmInicial: 73000,
          checklistSaida: checklistPadrao,
          pontos: pontosSvo,
        },
      });
      await tx.saidaOrdem.upsert({
        where: { ordemId: ordemSvoAtivaId },
        update: {
          saidaId: id("saida:svo:3"),
          visitadaEm: null,
        },
        create: {
          saidaId: id("saida:svo:3"),
          ordemId: ordemSvoAtivaId,
          visitadaEm: null,
        },
      });
    },
    { maxWait: 15_000, timeout: 120_000 },
  );
  console.log(
    `Cenários FSPH atualizados: ${accounts.length} usuários, 5 perfis, ${MOTORISTAS_FSPH.length} motoristas da FSPH, ${totalVeiculos} veículos/equipamentos da FSPH, 3 fornecedores, 12 viagens, 10 abastecimentos, 4 manutenções, 2 multas e 7 chamados SVO.`,
  );
  console.log(`Acessos e senha: ${credentialsPath} (ignorado pelo Git).`);
}
