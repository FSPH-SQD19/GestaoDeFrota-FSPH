import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.route("**/api/v1/auth/sessao", (route) =>
    route.fulfill({ status: 401, json: { message: "Entre no sistema para continuar." } }),
  );
  await page.route("**/api/v1/auth/csrf", (route) =>
    route.fulfill({ json: { csrfToken: "a".repeat(64) } }),
  );
  await page.goto("/");
});

test("exibe o login e permite solicitar recuperação de senha", async ({ page }, testInfo) => {
  await expect(page).toHaveTitle(/Rota.*FSPH/);
  await expect(page.locator("vite-error-overlay")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("login.png") });
  await expect(page.getByLabel("E-mail", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Senha", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Recuperar senha" }).click();
  await expect(page.getByRole("heading", { name: "Recuperação de senha" })).toBeVisible();
  await page.route("**/api/v1/auth/recuperar-senha", (route) =>
    route.fulfill({
      json: {
        mensagem:
          "Se o e-mail estiver associado a uma conta ativa, enviaremos instruções para redefinir sua senha.",
      },
    }),
  );
  await page.getByRole("textbox", { name: "E-mail" }).fill("teste@fsph.se.gov.br");
  const requestPromise = page.waitForRequest("**/api/v1/auth/recuperar-senha");
  await page.getByRole("button", { name: "Enviar link de recuperação" }).click();
  const request = await requestPromise;
  expect(request.method()).toBe("POST");
  expect(request.postDataJSON()).toEqual({ email: "teste@fsph.se.gov.br" });
  await expect(page.getByText(/Se o e-mail estiver associado a uma conta ativa/)).toBeVisible();

  await page.getByRole("button", { name: "Voltar para o login" }).click();
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
});

test("valida a senha antes de enviar as credenciais", async ({ page }) => {
  const loginRequests: string[] = [];
  await page.route("**/api/v1/auth/login", async (route) => {
    loginRequests.push(route.request().url());
    await route.abort();
  });
  await page.getByLabel("E-mail", { exact: true }).fill("teste@fsph.se.gov.br");
  await page.getByLabel("Senha", { exact: true }).fill("123");
  await page.getByRole("button", { name: "Acessar", exact: true }).click();

  await expect(page.getByText("A senha deve possuir pelo menos 6 caracteres.")).toBeVisible();
  expect(loginRequests).toEqual([]);
});

test("orienta o usuário quando não consegue conectar ao sistema", async ({ page }) => {
  await page.route("**/api/v1/auth/login", (route) => route.abort("failed"));
  await page.getByLabel("E-mail", { exact: true }).fill("teste@fsph.se.gov.br");
  await page.getByLabel("Senha", { exact: true }).fill("senha-valida");
  await page.getByRole("button", { name: "Acessar", exact: true }).click();
  await expect(
    page.getByText(
      "Não foi possível conectar ao sistema. Verifique sua conexão e tente novamente.",
    ),
  ).toBeVisible();
});

test("apresenta a mensagem padronizada do limite de tentativas", async ({ page }) => {
  await page.route("**/api/v1/auth/login", (route) =>
    route.fulfill({
      status: 429,
      headers: { "Retry-After": "900" },
      json: {
        statusCode: 429,
        message: "Muitas tentativas. Tente novamente em 15 minutos.",
        errors: [],
      },
    }),
  );
  await page.getByLabel("E-mail", { exact: true }).fill("teste@fsph.se.gov.br");
  await page.getByLabel("Senha", { exact: true }).fill("senha-valida");
  await page.getByRole("button", { name: "Acessar", exact: true }).click();
  await expect(page.getByText("Muitas tentativas. Tente novamente em 15 minutos.")).toBeVisible();
});

test("envia as credenciais e apresenta a rejeição da API", async ({ page }) => {
  await page.route("**/api/v1/auth/login", (route) =>
    route.fulfill({
      status: 401,
      json: {
        statusCode: 401,
        message: "E-mail ou senha incorretos. Confira os dados e tente novamente.",
        errors: [],
      },
    }),
  );
  await page.getByLabel("E-mail", { exact: true }).fill("teste@fsph.se.gov.br");
  await page.getByLabel("Senha", { exact: true }).fill("senha-incorreta");
  const requestPromise = page.waitForRequest("**/api/v1/auth/login");
  await page.getByRole("button", { name: "Acessar", exact: true }).click();
  const request = await requestPromise;

  expect(request.method()).toBe("POST");
  expect(request.postDataJSON()).toEqual({
    email: "teste@fsph.se.gov.br",
    senha: "senha-incorreta",
  });
  await expect(
    page.getByText("E-mail ou senha incorretos. Confira os dados e tente novamente.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Acessar", exact: true })).toBeEnabled();
});

test("restaura a sessão pelo servidor sem credenciais no localStorage e revoga no logout", async ({
  page,
}) => {
  let active = true;
  await page.route("**/api/v1/auth/sessao", (route) =>
    active
      ? route.fulfill({
          json: {
            usuario: {
              id: "test",
              nome: "Pessoa Teste",
              email: "teste@example.test",
              perfis: ["MOTORISTA"],
            },
          },
        })
      : route.fulfill({ status: 401, json: { message: "Sessão encerrada" } }),
  );
  await page.route("**/api/v1/auth/logout", async (route) => {
    expect(route.request().headers()["x-csrf-token"]).toBe("a".repeat(64));
    active = false;
    await route.fulfill({ status: 204 });
  });
  await page.evaluate(() => localStorage.removeItem("@fsph_frota_session_activity"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Minhas Viagens" })).toBeVisible();
  const conta = page.getByRole("button", { name: "Conta", exact: true });
  const menu = page.getByRole("button", { name: "Abrir menu" });
  if (await conta.isVisible()) await conta.click();
  else if (await menu.isVisible()) await menu.click();
  else await page.locator("aside").hover();
  await expect(page.getByRole("button", { name: "Encerrar sessão" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("@fsph_frota_token"))).toBeNull();
  await page.getByRole("button", { name: "Encerrar sessão" }).click();
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
});

test("encerra a sessão após 30 minutos de inatividade no navegador", async ({ page }) => {
  await page.clock.install();
  let logoutCalls = 0;
  await page.route("**/api/v1/auth/sessao", (route) =>
    route.fulfill({
      json: {
        usuario: {
          id: "timer-test",
          nome: "Pessoa Timer",
          email: "timer@example.test",
          perfis: ["MOTORISTA"],
        },
      },
    }),
  );
  await page.route("**/api/v1/auth/logout", (route) => {
    logoutCalls++;
    return route.fulfill({ status: 204 });
  });
  await page.evaluate(() => localStorage.removeItem("@fsph_frota_session_activity"));
  await page.reload();
  await expect(page.getByRole("heading", { name: "Minhas Viagens" })).toBeVisible();
  await page.clock.fastForward(30 * 60 * 1000);
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
  await expect.poll(() => logoutCalls).toBe(1);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Acessar o sistema" })).toBeVisible();
});
