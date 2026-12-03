import { expect, test } from "@playwright/test";

const sessao = {
  usuario: {
    id: "externo-qa",
    nome: "Pessoa Teste",
    email: "svo@example.com",
    perfis: ["EXTERNO"],
  },
};
const protocolo = "SVOE-2026-0001";
const endpoint = /\/api\/v1\/svo\/solicitacoes-externas(?:\/[^?]+)?(?:\?.*)?$/;

test("login por teclado, solicitação e complementação sem expor dados internos", async ({
  page,
  isMobile,
}) => {
  await page.route("**/api/v1/auth/sessao", (route) => route.fulfill({ status: 401, json: {} }));
  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({ json: { csrfToken: "teste" } }),
  );
  await page.route("**/api/v1/auth/login", (route) => route.fulfill({ json: sessao }));
  let primeiraChave: string | undefined;
  let abriu = false;
  let complementou = false;
  await page.route(endpoint, async (route) => {
    switch (route.request().method()) {
      case "POST":
        expect(route.request().postDataJSON()).toEqual({
          contatoNome: "Pessoa Teste",
          contatoTelefone: "79999990000",
          enderecoOcorrencia: "Rua de Teste, 10",
          relatoOcorrencia: "Descrição sintética para atendimento.",
          ...(!isMobile && primeiraChave ? { nomeFalecido: "Identificação sintética" } : {}),
        });
        const chave = route.request().headers()["idempotency-key"];
        expect(chave).toBeTruthy();
        if (!isMobile && !primeiraChave) {
          primeiraChave = chave;
          return route.fulfill({ status: 400, json: { errors: [{ campo: "nomeFalecido" }] } });
        }
        if (primeiraChave) expect(chave).toBe(primeiraChave);
        abriu = true;
        return route.fulfill({ status: 201, json: { protocolo } });
      case "PATCH":
        expect(route.request().postDataJSON()).toEqual({ complemento: "Complemento sintético." });
        complementou = true;
        return route.fulfill({ json: {} });
      default:
        return route.fulfill({
          json: {
            meta: { totalPages: abriu ? 1 : 0 },
            data: abriu
              ? [
                  {
                    id: "solicitacao-qa",
                    protocolo,
                    situacao: complementou ? "Recebida" : "Precisamos de mais informações",
                    mensagem: complementou ? "Em análise." : "Complete a descrição da ocorrência.",
                    permiteComplementar: !complementou,
                    relatoOcorrencia: "Informação restrita de teste",
                  },
                ]
              : [],
          },
        });
    }
  });

  await page.goto("/portal-svo");
  const email = page.getByRole("textbox", { name: "E-mail" });
  await expect(email).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(email).toBeFocused();
  await page.keyboard.type("svo@example.com");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Senha")).toBeFocused();
  await page.keyboard.type("SenhaTeste123");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Nova solicitação" })).toBeVisible();
  await expect(page.getByText("Dashboard", { exact: true })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );

  await page.getByLabel("Nome do contato").fill("Pessoa Teste");
  await page.getByLabel("Telefone do contato com DDD").fill("79999990000");
  await page.getByLabel("Endereço da ocorrência").fill("Rua de Teste, 10");
  await page.getByLabel("Descrição da ocorrência").fill("Descrição sintética para atendimento.");
  await page.getByRole("button", { name: "Enviar solicitação" }).click();
  if (!isMobile) {
    const identificacao = page.getByLabel("Identificação do falecido");
    await expect(identificacao).toBeFocused();
    await identificacao.fill("Identificação sintética");
    await page.getByRole("button", { name: "Enviar solicitação" }).click();
  }
  await expect(page.getByText(`Solicitação recebida. Protocolo ${protocolo}.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: new RegExp(protocolo) })).toBeVisible();
  await expect(page.getByText("Informação restrita de teste")).toHaveCount(0);
  await page.getByLabel("Informações complementares").fill("Complemento sintético.");
  await page.getByRole("button", { name: "Enviar complemento" }).click();
  await expect(
    page.getByText("Complementação enviada. A solicitação voltou para análise."),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: `${protocolo} · Recebida` })).toBeVisible();
});

test("permite retentar após falha de rede e 403 e pede novo login após 401", async ({ page }) => {
  await page.route("**/api/v1/auth/sessao", (route) => route.fulfill({ json: sessao }));
  let tentativa = 0;
  await page.route(endpoint, (route) => {
    tentativa += 1;
    if (tentativa === 1) return route.abort("failed");
    return route.fulfill({ status: tentativa === 2 ? 503 : tentativa === 3 ? 403 : 401, json: {} });
  });

  await page.goto("/portal-svo");
  await expect(page.getByRole("alert")).toContainText("Não foi possível conectar");
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(page.getByRole("alert")).toContainText("O atendimento está indisponível");
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(page.getByRole("alert")).toContainText("A ação não foi autorizada");
  await page.getByRole("button", { name: "Atualizar" }).click();
  await expect(page.getByRole("heading", { name: "Entrar no portal" })).toBeVisible();
  await expect(page.getByText("Sua sessão expirou. Entre novamente para continuar.")).toBeVisible();
});

test("cadastro usa a API externa e abre o portal com a nova sessão", async ({ page }) => {
  let cadastrou = false;
  await page.route("**/api/v1/auth/sessao", (route) =>
    route.fulfill(cadastrou ? { json: sessao } : { status: 401, json: {} }),
  );
  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({ json: { csrfToken: "teste" } }),
  );
  await page.route("**/api/v1/auth/cadastro-externo", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      nome: "Pessoa Teste",
      email: "svo@example.com",
      telefone: "79999990000",
      senha: "SenhaTeste123",
    });
    cadastrou = true;
    return route.fulfill({ status: 201, json: sessao });
  });
  await page.route(endpoint, (route) =>
    route.fulfill({ json: { data: [], meta: { totalPages: 0 } } }),
  );
  await page.goto("/portal-svo/cadastro");
  await page.getByLabel("Nome completo").fill("Pessoa Teste");
  await page.getByLabel("E-mail").fill("svo@example.com");
  await page.getByLabel("Telefone com DDD").fill("79999990000");
  await page.getByLabel("Senha").fill("SenhaTeste123");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByRole("heading", { name: "Nova solicitação" })).toBeVisible();
});
