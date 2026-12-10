import { getWorkerRuntime } from "./runtime";
export function diarioConfig() {
  const runtime = getWorkerRuntime();
  const osrmUrl = (runtime?.osrmUrl ?? process.env.OSRM_URL)?.trim();
  const roteirizacaoPublica = !osrmUrl && runtime?.driverPublicRouting === "true";
  return {
    enabled: (runtime?.driverPwaEnabled ?? process.env.DRIVER_PWA_ENABLED) === "true",
    roteirizacaoPublica,
    osrmUrl: roteirizacaoPublica ? "https://routing.openstreetmap.de/routed-car/" : osrmUrl,
    osrmToken: roteirizacaoPublica ? undefined : (runtime?.osrmToken ?? process.env.OSRM_TOKEN),
  };
}
