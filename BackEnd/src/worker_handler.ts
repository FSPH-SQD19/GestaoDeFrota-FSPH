import { validateAuthSecret } from "./config/auth";
import { withWorkerRuntime } from "./config/runtime";
import { createPrismaClient } from "./lib/prisma";
export interface WorkerBindings {
  HYPERDRIVE: { connectionString: string };
  JWT_SECRET: string;
  APP_ORIGINS?: string;
  JWT_ISSUER?: string;
  JWT_AUDIENCE?: string;
  DRIVER_PWA_ENABLED?: string;
  DRIVER_PUBLIC_ROUTING?: string;
  OSRM_URL?: string;
  OSRM_TOKEN?: string;
  RESEND_API_KEY?: string;
  PASSWORD_RESET_FROM?: string;
  FRONTEND_URL?: string;
}
export interface WorkerContext {
  waitUntil(promise: Promise<unknown>): void;
}
export function createWorkerHandler(
  handler: (request: Request, env: WorkerBindings, context: WorkerContext) => Promise<Response>,
) {
  return async function fetch(
    request: Request,
    env: WorkerBindings,
    context: WorkerContext,
  ): Promise<Response> {
    try {
      validateAuthSecret(env.JWT_SECRET);
      const client = createPrismaClient(env.HYPERDRIVE.connectionString);
      const tarefasEmSegundoPlano: Promise<unknown>[] = [];
      return await withWorkerRuntime(
        {
          prisma: client,
          secret: env.JWT_SECRET,
          origin: new URL(request.url).origin,
          clientIp: request.headers.get("CF-Connecting-IP") || "unknown",
          appOrigins: env.APP_ORIGINS,
          driverPwaEnabled: env.DRIVER_PWA_ENABLED,
          driverPublicRouting: env.DRIVER_PUBLIC_ROUTING,
          osrmUrl: env.OSRM_URL,
          osrmToken: env.OSRM_TOKEN,
          resendApiKey: env.RESEND_API_KEY,
          passwordResetFrom: env.PASSWORD_RESET_FROM,
          frontendUrl: env.FRONTEND_URL,
          waitUntil: (promise) => {
            tarefasEmSegundoPlano.push(promise);
            context.waitUntil(promise);
          },
          issuer: env.JWT_ISSUER || "fsph-frota-api-hml",
          audience: env.JWT_AUDIENCE || "fsph-frota-web-hml",
        },
        async () => {
          try {
            return await handler(request, env, context);
          } finally {
            context.waitUntil(
              Promise.allSettled(tarefasEmSegundoPlano)
                .then(() => client.$disconnect())
                .catch(() => {
                  console.error("Falha ao encerrar conexão da requisição.");
                }),
            );
          }
        },
      );
    } catch {
      console.error("Falha de configuração ou execução do Worker.");
      return Response.json(
        { message: "O sistema está indisponível no momento. Tente novamente em alguns instantes." },
        { status: 503, headers: { "Cache-Control": "no-store" } },
      );
    }
  };
}
