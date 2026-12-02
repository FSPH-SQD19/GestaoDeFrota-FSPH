import React, { lazy, Suspense, useEffect, useState } from "react";
import { AuthProvider } from "./contexts/AuthContext";
import { useAuth } from "./contexts/auth";
import { LoginPage } from "./pages/auth/LoginPage";
import { ForgotPasswordPage } from "./pages/auth/ForgotPasswordPage";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { podeAcessar, telaInicial, type TabId } from "./config/navigation";
import { api, EVENTO_SESSAO_PORTAL_EXPIRADA } from "./services/api";
import { AcessoExternoSvo, PortalExternoSvo } from "./pages/svo/PortalExternoSvo";
import { TriagemExternaSvo } from "./pages/svo/TriagemExternaSvo";

const MotoristaPwa = lazy(() => import("./features/motorista/MotoristaPwa"));
const CentralOperacional = lazy(() => import("./features/motorista/CentralOperacional"));

const SvoPage = lazy(() =>
  import("./pages/svo/SvoPage").then((module) => ({ default: module.SvoPage })),
);
const SolicitacoesExternasSvoPage = lazy(() =>
  import("./pages/solicitacoes/SolicitacoesExternasSvoPage").then((module) => ({
    default: module.SolicitacoesExternasSvoPage,
  })),
);

const DashboardPage = lazy(() =>
  import("./pages/dashboard/DashboardPage").then((module) => ({ default: module.DashboardPage })),
);
const VeiculosPage = lazy(() =>
  import("./pages/veiculos/VeiculosPage").then((module) => ({ default: module.VeiculosPage })),
);
const AvariasPage = lazy(() =>
  import("./pages/avarias/AvariasPage").then((module) => ({ default: module.AvariasPage })),
);
const AgendaPage = lazy(() =>
  import("./pages/solicitacoes/AgendaPage").then((module) => ({ default: module.AgendaPage })),
);
const SolicitacoesPage = lazy(() =>
  import("./pages/solicitacoes/SolicitacoesPage").then((module) => ({
    default: module.SolicitacoesPage,
  })),
);
const MinhasViagensPage = lazy(() =>
  import("./pages/viagens/MinhasViagensPage").then((module) => ({
    default: module.MinhasViagensPage,
  })),
);
const MinhasColetasSvoPage = lazy(() =>
  import("./pages/svo/MinhasColetasSvoPage").then((module) => ({
    default: module.MinhasColetasSvoPage,
  })),
);
const MotoristasPage = lazy(() =>
  import("./pages/motorista/MotoristaPage").then((module) => ({ default: module.MotoristasPage })),
);

const RelatoriosPage = lazy(() =>
  import("./pages/relatorios/RelatoriosPage").then((module) => ({
    default: module.RelatoriosPage,
  })),
);

const UsuariosPage = lazy(() =>
  import("./pages/usuarios/UsuariosPage").then((module) => ({ default: module.UsuariosPage })),
);

const AuditoriaPage = lazy(() =>
  import("./pages/auditoria/AuditoriaPage").then((module) => ({ default: module.AuditoriaPage })),
);

const AppContent: React.FC = () => {
  const { isAuthenticated, isLoading, user } = useAuth();
  const roles = user?.roles ?? [];
  const somenteExterno = roles.length === 1 && roles[0] === "EXTERNO";
  const [sessaoPortalExpirada, setSessaoPortalExpirada] = useState(false);
  const caminho = window.location.pathname.replace(/\/$/, "");
  const noPortal = caminho === "/portal-svo" || caminho === "/portal-svo/cadastro";

  useEffect(() => {
    const avisar = () => setSessaoPortalExpirada(true);
    window.addEventListener(EVENTO_SESSAO_PORTAL_EXPIRADA, avisar);
    return () => window.removeEventListener(EVENTO_SESSAO_PORTAL_EXPIRADA, avisar);
  }, []);

  const resetToken = new URLSearchParams(window.location.search).get("resetToken");
  const [authView, setAuthView] = useState<"login" | "forgot">(() =>
    resetToken ? "forgot" : "login",
  );
  const voltarAoLogin = () => {
    window.history.replaceState({}, "", window.location.pathname);
    setAuthView("login");
  };
  const [activeTab, setActiveTab] = useState<TabId>(() =>
    window.location.pathname === "/motorista" && roles.includes("MOTORISTA")
      ? "viagens"
      : telaInicial(roles),
  );
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [pwaConfig, setPwaConfig] = useState<{ motoristaId: string; enabled: boolean } | null>(
    null,
  );
  const motoristaId = isAuthenticated && roles.includes("MOTORISTA") ? user?.id : undefined;
  const pwaHabilitado = pwaConfig?.motoristaId === motoristaId ? pwaConfig?.enabled : null;

  useEffect(() => {
    if (!motoristaId) return;
    let active = true;
    void api
      .get<{ enabled: boolean }>("/api/v1/motorista/config")
      .then(({ data }) => {
        if (active) setPwaConfig({ motoristaId, enabled: data.enabled !== false });
      })
      .catch(() => {
        // O PWA restaura a saída local e apresenta a falha de conexão ou sessão.
        if (active) setPwaConfig({ motoristaId, enabled: true });
      });
    return () => {
      active = false;
    };
  }, [motoristaId]);

  if (isLoading) {
    return (
      <div className="min-h-screen w-full flex items-center justify-center bg-[#F6F7F9] font-sans">
        <div className="flex flex-col items-center gap-3">
          <div className="w-7 h-7 border-2 border-slate-300 border-t-slate-900 rounded-full animate-spin" />
          <span role="status" className="text-xs text-slate-500 font-medium">
            Carregando sistema FSPH...
          </span>
        </div>
      </div>
    );
  }

  if (resetToken) {
    return <ForgotPasswordPage token={resetToken} onBackToLogin={voltarAoLogin} />;
  }

  // Visualização de telas não autenticadas (Login / Esqueci a Senha)
  if (!isAuthenticated) {
    if (noPortal || sessaoPortalExpirada) {
      return (
        <AcessoExternoSvo
          cadastro={caminho === "/portal-svo/cadastro"}
          sessaoExpirada={sessaoPortalExpirada}
          onLogin={() => setSessaoPortalExpirada(false)}
        />
      );
    }
    if (authView === "forgot") {
      return <ForgotPasswordPage onBackToLogin={voltarAoLogin} />;
    }
    return <LoginPage onNavigateToForgot={() => setAuthView("forgot")} />;
  }

  if (somenteExterno) return <PortalExternoSvo key={user?.id} />;
  if (noPortal || roles.includes("EXTERNO")) return <AcessoExternoSvo acessoNegado />;

  // Se o perfil atual não tiver acesso à aba selecionada, cai na tela inicial do perfil
  const currentTab: TabId =
    window.location.pathname === "/motorista" && roles.includes("MOTORISTA")
      ? "viagens"
      : podeAcessar(activeTab, roles)
        ? activeTab
        : telaInicial(roles);

  if (currentTab === "viagens" && pwaHabilitado !== false)
    return (
      <Suspense
        fallback={
          <div role="status" className="grid min-h-dvh place-items-center bg-slate-100">
            Carregando suas viagens...
          </div>
        }
      >
        {pwaHabilitado === null ? (
          <div role="status" className="grid min-h-dvh place-items-center bg-slate-100">
            Carregando suas viagens...
          </div>
        ) : (
          <MotoristaPwa
            onOpenManagement={
              roles.some((role) => ["ADMIN", "GESTOR", "SVO", "SOLICITANTE"].includes(role))
                ? () => {
                    window.history.replaceState(null, "", "/");
                    setActiveTab(telaInicial(roles));
                  }
                : undefined
            }
          />
        )}
      </Suspense>
    );

  // Shell Autenticado (Sidebar + Header + Conteúdo)
  return (
    <div className="min-h-screen bg-[#F6F7F9] flex flex-col lg:flex-row font-sans text-slate-900 selection:bg-slate-900 selection:text-white">
      <Sidebar
        activeTab={currentTab}
        onSelectTab={(tab) => {
          if (window.location.pathname === "/motorista" && tab !== "viagens")
            window.history.replaceState(null, "", "/");
          setActiveTab(tab);
        }}
        isMobileOpen={isMobileMenuOpen}
        onCloseMobile={() => setIsMobileMenuOpen(false)}
      />

      {/* Área Central de Conteúdo Responsiva */}
      <div className="flex-1 flex flex-col min-w-0 px-4 sm:px-6 lg:px-8 py-4 lg:py-5 max-w-[1440px] w-full mx-auto">
        <Header onToggleMobileMenu={() => setIsMobileMenuOpen(true)} />

        {/* Conteúdo Dinâmico conforme a Aba Selecionada */}
        <main className="mt-2 flex-1">
          <Suspense
            fallback={
              <div
                role="status"
                className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500"
              >
                Carregando módulo...
              </div>
            }
          >
            {currentTab === "dashboard" && <DashboardPage />}
            {currentTab === "veiculos" && <VeiculosPage />}
            {currentTab === "avarias" && <AvariasPage />}

            {currentTab === "rastreamento" && <CentralOperacional />}
            {currentTab === "viagens" && <MinhasViagensPage />}
            {currentTab === "coletasSvo" && <MinhasColetasSvoPage />}

            {currentTab === "motoristas" && <MotoristasPage />}

            {currentTab === "solicitacoes" && <SolicitacoesPage />}
            {currentTab === "triagemExternaSvo" && <TriagemExternaSvo />}
            {currentTab === "solicitacoesExternasSvo" && <SolicitacoesExternasSvoPage />}
            {currentTab === "agenda" && <AgendaPage />}

            {currentTab === "svo" && <SvoPage />}

            {currentTab === "relatorios" && <RelatoriosPage />}
            {currentTab === "usuarios" && <UsuariosPage />}
            {currentTab === "auditoria" && <AuditoriaPage />}
          </Suspense>
        </main>
      </div>
    </div>
  );
};

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
