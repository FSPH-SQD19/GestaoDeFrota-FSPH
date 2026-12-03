# Documentação de Uso de IA no Desenvolvimento, Engenharia de Prompt e Viabilidade Econômica

> **Fundação de Saúde Parreiras Horta (FSPH) · Squad 19 — ROTA**  
> **Entrega Final — Takeoff (Porto Digital & Unit)**  
> _Critérios atendidos: **1.2** (Documentação de IA e Engenharia de Prompt), **1.4** (Rastreabilidade), **2.2** (Análise de Custo e Viabilidade Econômica) e **2.3** (Limites, Qualidade e Aprendizados)._

---

## 1. Contexto Real de Uso de IA no Projeto (Critério 1.2)

O sistema **ROTA** centraliza a gestão da frota administrativa (viagens institucionais do HEMOSE, LACEN e áreas internas) e a operação 24/7 do **Serviço de Verificação de Óbito (SVO)** da FSPH em Sergipe.

Conforme o escopo definido pelo parceiro e alinhado com a mentoria, **a solução não possui chamadas a modelos de IA (LLMs) em tempo de execução**. Todas as regras de negócio, validações sanitárias, controle de concorrência, permissões RBAC e cálculo de rotas funcionam de maneira determinística no código da aplicação e no banco de dados.

A Inteligência Artificial foi utilizada de forma estruturada **no processo de engenharia de software**, apoiando a equipe na modelagem, implementação, revisão de concorrência, criação de massa de dados sintéticos e escrita de testes automatizados:

```mermaid
flowchart TD
    REQ["Requisitos FSPH & Regras Operacionais"] --> PROMPTS["Acervo Versionado (prompts/ PRM-01 a PRM-05)"]
    PROMPTS --> AI["Ferramentas de IA no Desenvolvimento (Gemini / Claude / GPT / Copilot)"]
    AI --> CODE["Código TypeScript + Prisma + React + PostGIS/OSRM"]
    CODE --> QA["Validação (Code Review + tsc + oxlint 0 warnings + 1.271 testes + Playwright)"]
    QA --> PROD["ROTA em Produção / HML (100% Determinístico, sem LLM em Runtime)"]
```

### 1.1 Ferramentas de IA Utilizadas no Desenvolvimento

| Ferramenta / Serviço                      | Papel no Ciclo de Desenvolvimento                                                                                                      | Impacto Técnico Observado                                                                               |
| :---------------------------------------- | :------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------ |
| **Google Gemini / Antigravity**           | Estruturação de camadas, modelagem Prisma/PostGIS, fluxos do SVO, cancelamento formal, Trilha de Auditoria LGPD e suítes Vitest.       | Aceleração da implementação de regras complexas com validação completa por testes unitários e de rota.  |
| **Anthropic Claude & OpenAI GPT / Codex** | Revisão de transações concorrentes, massa de dados determinística (`seed-demo.ts`) e lógica offline do PWA do motorista (`IndexedDB`). | Detecção preventiva de condições de corrida (_race conditions_) em alocações, cancelamentos e reservas. |
| **GitHub Copilot**                        | Autocompletar contextual em TypeScript, componentes React/Tailwind e contratos de validação Zod.                                       | Padronização de código e redução de código repetitivo entre os integrantes da squad.                    |

---

## 2. Prompts Estruturantes do Desenvolvimento (Critérios 1.2 e 1.4)

Os prompts principais que guiaram a construção e o refinamento do sistema estão versionados e rastreados por histórico de commits na pasta [`../prompts/`](../prompts/README.md):

1. **[`PRM-01` — Arquitetura em Camadas e Modelagem Prisma (`v1.0` → `v3.0`)](../prompts/01-arquitetura-e-modelagem.md)**
   - Define a separação `Controller -> Service -> Prisma`, validação estrita com `Zod`, tratamento padronizado de erros (`HttpError`) e controle de concorrência transacional.
2. **[`PRM-02` — Regras Sanitárias do SVO, Capacidade e SLA (`v1.0` → `v4.0`)](../prompts/02-regras-negocio-e-svo.md)**
   - Formaliza a triagem SVO vs. IML, limite físico de `capacidadeMaxima` (4 urnas) nas viaturas SVO, ciclo obrigatório de `DESINFECCAO`, remanejamento operacional e cálculo de SLA.
3. **[`PRM-03` — Qualidade, Testes, Sessão HttpOnly, CSRF e E2E (`v1.2` → `v3.5`)](../prompts/03-qualidade-testes-e-seguranca.md)**
   - Sustenta a suíte de **1.271 testes automatizados** (`1.030` Back-End + `241` Front-End), **13 specs E2E em Playwright**, política de zero warnings no `oxlint --deny-warnings`, sessões revogáveis com cookies `HttpOnly`, proteção CSRF e rate limiting.
4. **[`PRM-04` — Massa Sintética Determinística e Auditoria LGPD (`v1.1` → `v3.0`)](../prompts/04-massa-dados-sinteticos-lgpd.md)**
   - Define o script idempotente `seed-demo.ts` (sem exposição de dados pessoais reais de cidadãos/pacientes) e a sanitização recursiva (`sanitizarLgpd`) na Trilha de Auditoria administrativa (`GET /api/v1/auditoria`).
5. **[`PRM-05` — PWA do Motorista Offline-First, OSRM/PostGIS e Governança (`v1.0` → `v2.0`)](../prompts/05-pwa-motorista-osrm-e-governanca.md)**
   - Especifica o diário operacional mobile com fila offline em IndexedDB (`idb`), mapas MapLibre GL + OSRM/PostGIS, acompanhamento de avarias do checklist e relatórios exportáveis em CSV/PDF (`pdf-lib`).

---

## 3. Análise de Custo e Viabilidade Econômica (Critério 2.2)

### 3.1 Custos Reais de IA e de Operação da Solução

| Dimensão                                       | Situação Real no Projeto ROTA                                                                                                     | Custo Recorrente para a FSPH |
| :--------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------- | :--------------------------: |
| **IA em Produção (chamada / token / usuário)** | Não há APIs de LLM integradas ao runtime da aplicação; todas as regras operacionais rodam de forma determinística no Back-End.    |      **R\$ 0,00 / mês**      |
| **IA no Processo de Desenvolvimento**          | Ferramentas utilizadas pela equipe (Gemini/Antigravity, Claude, GPT/Codex e GitHub Copilot) em planos individuais/educacionais.   | Absorvido no desenvolvimento |
| **Mapas e Roteirização Geoespacial**           | Uso de `MapLibre GL` + tiles vetoriais `OpenFreeMap` e motor open-source `OSRM` + `PostGIS`, sem cobrança por requisição de rota. |   Apenas infra de servidor   |

### 3.2 Trade-offs de Custo x Qualidade

- **Código determinístico + OSRM/PostGIS vs. APIs pagas por requisição:** Manter as regras de alocação, conflito de agenda, biossegurança e roteirização em código TypeScript determinístico e ferramentas open-source elimina latência de inferência externa, evita custos variáveis em dólar por token ou por chamada de mapa e assegura comportamento 100% reproduzível.
- **Contrapartida de engenharia:** Essa escolha exige especificação cuidadosa e alta cobertura de testes automatizados para cada regra de negócio — exatamente a frente em que o uso de IA no desenvolvimento trouxe o maior retorno de produtividade para a equipe.

### 3.3 Viabilidade Econômica em Escala de Produção

Para um órgão público estadual como a FSPH, não depender de faturamento variável internacional (por token de LLM ou por requisição de API de mapas) simplifica a sustentabilidade orçamentária e evita entraves administrativos e licitatórios. O crescimento do número de usuários, viagens ou chamados do SVO impacta apenas o dimensionamento convencional de banco PostgreSQL/PostGIS e servidor web/OSRM, podendo operar em nuvem enxuta ou na infraestrutura própria do Estado.

---

## 4. Limites, Garantia de Qualidade e Aprendizados (Critério 2.3)

### 4.1 "E se a IA falhasse?"

- **Na Operação em Produção:** Como o ROTA não depende de provedores externos de IA para funcionar, qualquer queda na OpenAI, Anthropic ou Google tem **impacto zero** sobre a frota administrativa e o atendimento do SVO. Para falhas de conectividade ou do serviço OSRM em campo, o back-end possui fallback geodésico e o PWA do motorista persiste comandos e coordenadas localmente via **IndexedDB** (`FrontEnd/src/features/motorista/offline.ts`).
- **No Ciclo de Desenvolvimento:** Erros ou alucinações gerados por IA durante a escrita de código foram contidos antes do merge na `master` pelas verificações automatizadas do CI e pela revisão humana em Pull Requests (casos detalhados em [`PROMPTS_QUE_FALHARAM.md`](PROMPTS_QUE_FALHARAM.md)).

### 4.2 O que a Equipe Deixou de Delegar à IA

1. **Triagem SVO vs. IML:** Decidir se um óbito é natural ou se há indício de violência/causa externa possui implicação legal e pericial. A triagem e a aprovação permanecem 100% humanas (`SVO` e `GESTOR`).
2. **Alocação Probabilística e Biossegurança:** Separação de frotas, limite de capacidade das viaturas, bloqueio automático em `DESINFECCAO` e conflito de agenda são garantidos por regras determinísticas e locks no banco de dados.
3. **Autenticação, RBAC e Concorrência:** Sessões `HttpOnly`, proteção `CSRF`, rate limiting e transações concorrentes foram revisados manualmente e protegidos por testes específicos.
4. **Uso de Dados Reais em Prompts (LGPD):** Nenhum dado pessoal real de pacientes, falecidos ou servidores foi enviado a ferramentas de IA.

### 4.3 Processo de Garantia de Qualidade dos Outputs de IA

Todo código produzido com apoio de IA passou por **4 camadas obrigatórias** antes de chegar à branch `master`:

1. **Checagem Estrita de Tipos (`tsc -p tsconfig.test.json`)** no Back-End e Front-End;
2. **Análise Estática com Tolerância Zero (`oxlint --deny-warnings`)**: `0 warnings` e `0 errors` em **334 arquivos** (`161` Back-End + `173` Front-End);
3. **Suíte Automatizada no CI (GitHub Actions)**: **1.271 testes passando** (`1.030` testes no Back-End em 56 arquivos + `241` testes no Front-End em 39 arquivos), além de **13 specs E2E com Playwright** (incluindo testes em contêineres Docker para dupla alocação, segurança, proxy e portal externo SVO);
4. **Code Review Humano em Pull Requests e Auditoria Exploratória** simulando todos os perfis de acesso do sistema (`ADMIN`, `GESTOR`, `SVO`, `MOTORISTA`, `SOLICITANTE` e `EXTERNO`).
