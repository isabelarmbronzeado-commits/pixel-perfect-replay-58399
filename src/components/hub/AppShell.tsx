import { LogoEscritorio } from "./LogoEscritorio";
import { ThemeToggle } from "./ThemeToggle";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { initials, useProfile } from "@/hooks/use-profile";
import {
  LayoutDashboard,
  Scale,
  Users,
  CalendarDays,
  ListChecks,
  Wallet,
  Calculator,
  Archive,
  Settings,
  Search,
  Bell,
  Menu,
  X,
  LogOut,
} from "lucide-react";
import { useState, type ReactNode } from "react";

const NAV = [
  { to: "/", label: "Visão geral", icon: LayoutDashboard },
  { to: "/processos", label: "Processos", icon: Scale },
  { to: "/clientes", label: "Clientes", icon: Users },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/prazos", label: "Prazos e tarefas", icon: ListChecks },
  { to: "/financeiro", label: "Financeiro", icon: Wallet },
  { to: "/orcamentos", label: "Calculadora de orçamentos", icon: Calculator },
  { to: "/arquivados", label: "Arquivados", icon: Archive },
  { to: "/configuracoes", label: "Configurações", icon: Settings },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const { data } = useProfile();
  const qc = useQueryClient();
  const navigate = useNavigate();
  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    try {
      const { cancelarAgendaPushNesteDispositivo } = await import("@/lib/agenda-push.browser");
      await cancelarAgendaPushNesteDispositivo();
    } catch {
      // Mesmo se o dispositivo estiver sem rede, a pessoa pode encerrar a sessão.
    }
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }
  const p = data?.profile;
  const path = useRouterState({ select: (s) => s.location.pathname });

  return (
    <div className="flex min-h-screen bg-background">
      {open && (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-30 bg-foreground/40 lg:hidden"
          onClick={() => setOpen(false)}
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground transition-transform lg:static lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}
      >
        <div className="relative flex items-center justify-between gap-2 border-b border-sidebar-border px-6 py-6">
          <div className="min-w-0">
            <p className="font-display text-2xl leading-none text-sidebar-accent-foreground">
              Bronzeado
            </p>
            <p className="mt-1 text-[11px] uppercase tracking-[0.25em] text-sidebar-primary">
              Advocacia · Hub
            </p>
          </div>
          <LogoEscritorio className="h-14 w-16" />
          <button
            className="absolute right-2 top-1 rounded-md p-1 lg:hidden"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-4">
          {NAV.map(({ to, label, icon: Icon }) => {
            const active = to === "/" ? path === "/" : path.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                onClick={() => setOpen(false)}
                className={`flex items-center gap-3 rounded-md px-3 py-2.5 text-sm transition-colors ${
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground shadow-[inset_3px_0_0_var(--sidebar-primary)]"
                    : "hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground"
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? "text-sidebar-primary" : ""}`} />
                {label}
              </Link>
            );
          })}
        </nav>
        <p className="border-t border-sidebar-border px-6 py-4 text-xs text-sidebar-foreground/60">
          Uso interno · America/Sao_Paulo
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-card/90 px-4 py-3 backdrop-blur lg:px-8">
          <button className="lg:hidden" aria-label="Abrir menu" onClick={() => setOpen(true)}>
            <Menu className="h-5 w-5" />
          </button>
          <label className="relative flex-1 max-w-xl">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              placeholder="Buscar processos, clientes, prazos…"
              className="w-full rounded-md border border-input bg-background py-2 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-ring/40"
            />
          </label>
          <ThemeToggle />
          <button
            aria-label="Notificações"
            className="relative rounded-md p-2 text-muted-foreground hover:bg-muted"
          >
            <Bell className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2 border-l border-border pl-3">
            <Link
              to="/perfil"
              className="flex items-center gap-2 rounded-md px-1 py-1 hover:bg-muted"
            >
              {data?.fotoUrl ? (
                <img src={data.fotoUrl} alt="" className="h-8 w-8 rounded-full object-cover" />
              ) : (
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground">
                  {p ? initials(p.nome_completo, p.email) : "…"}
                </div>
              )}
              <span className="hidden text-left text-sm leading-tight sm:block">
                <span className="block font-medium">
                  {p?.nome_completo || p?.email || "Carregando…"}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {`OAB/${p?.oab_uf?.trim() || "PB"} nº ${p?.oab_numero?.trim() || "000"}`}
                </span>
              </span>
            </Link>
            <button
              onClick={signOut}
              aria-label="Sair"
              title="Sair"
              className="rounded-md p-2 text-muted-foreground hover:bg-muted"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </header>
        <main className="flex-1 px-4 py-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
