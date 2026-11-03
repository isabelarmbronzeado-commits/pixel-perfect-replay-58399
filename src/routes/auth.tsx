import { ThemeToggle } from "@/components/hub/ThemeToggle";
import { LogoEscritorio } from "@/components/hub/LogoEscritorio";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar · Bronzeado Advocacia | Hub" },
      {
        name: "description",
        content: "Acesso restrito à equipe do escritório Bronzeado Advocacia.",
      },
      { property: "og:title", content: "Entrar · Bronzeado Advocacia | Hub" },
      {
        property: "og:description",
        content: "Acesso restrito à equipe do escritório Bronzeado Advocacia.",
      },
    ],
  }),
  component: AuthPage,
});

const input =
  "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-ring/40";

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"login" | "reset">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<{ type: "error" | "ok"; text: string } | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMsg(null);
    if (!/^\S+@\S+\.\S+$/.test(email))
      return setMsg({ type: "error", text: "Informe um e-mail válido." });
    setLoading(true);
    if (mode === "login") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      setLoading(false);
      if (error) return setMsg({ type: "error", text: "E-mail ou senha incorretos." });
      navigate({ to: "/", replace: true });
    } else {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      setLoading(false);
      if (error)
        return setMsg({
          type: "error",
          text: "Não foi possível enviar o e-mail. Tente novamente em instantes.",
        });
      setMsg({
        type: "ok",
        text: "Se o e-mail estiver cadastrado, você receberá um link para definir a senha.",
      });
    }
  }

  return (
    <div className="relative grid min-h-screen bg-background text-foreground lg:grid-cols-2">
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1 rounded-lg border border-border bg-card/95 px-2 py-1 shadow-sm">
        <span className="px-1 text-xs text-muted-foreground">Aparência</span>
        <ThemeToggle />
      </div>
      <div className="hidden flex-col justify-between bg-sidebar p-12 text-sidebar-foreground lg:flex">
        <div className="flex max-w-sm items-center gap-6">
          <div>
            <p className="font-display text-4xl text-sidebar-accent-foreground">Bronzeado</p>
            <p className="mt-1 text-xs uppercase tracking-[0.3em] text-sidebar-primary">
              Advocacia · Hub
            </p>
          </div>
          <LogoEscritorio className="h-20 w-24" />
        </div>
        <p className="max-w-sm font-display text-2xl leading-snug text-sidebar-accent-foreground/90">
          Processos, prazos, agenda e honorários do escritório em um só lugar.
        </p>
        <p className="text-xs text-sidebar-foreground/60">
          Acesso restrito à equipe, somente por convite.
        </p>
      </div>
      <div className="flex items-center justify-center px-6 pb-12 pt-24 lg:py-24">
        <form onSubmit={submit} className="w-full max-w-sm space-y-5">
          <div className="flex items-center justify-between gap-3 rounded-lg bg-sidebar p-4 text-sidebar-foreground lg:hidden">
            <div>
              <p className="font-display text-2xl text-sidebar-accent-foreground">Bronzeado</p>
              <p className="mt-1 text-[11px] uppercase tracking-[0.25em] text-sidebar-primary">
                Advocacia · Hub
              </p>
            </div>
            <LogoEscritorio className="h-16 w-20" />
          </div>
          <div>
            <h1 className="text-3xl font-semibold text-primary">
              {mode === "login" ? "Entrar" : "Recuperar senha"}
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {mode === "login"
                ? "Use o e-mail e a senha da sua conta."
                : "Enviaremos um link para definir uma nova senha."}
            </p>
          </div>
          <label className="block space-y-1.5 text-sm">
            <span className="font-medium">E-mail</span>
            <input
              className={input}
              type="email"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
          {mode === "login" && (
            <label className="block space-y-1.5 text-sm">
              <span className="font-medium">Senha</span>
              <input
                className={input}
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </label>
          )}
          {msg && (
            <p
              role="alert"
              className={`rounded-md px-3 py-2 text-sm ${msg.type === "error" ? "bg-destructive/10 text-destructive" : "bg-accent text-accent-foreground"}`}
            >
              {msg.text}
            </p>
          )}
          <button
            disabled={loading}
            className="w-full rounded-md bg-primary py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-60"
          >
            {loading ? "Aguarde…" : mode === "login" ? "Entrar" : "Enviar link"}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "reset" : "login");
              setMsg(null);
            }}
            className="w-full text-sm text-copper hover:underline"
          >
            {mode === "login" ? "Esqueci minha senha" : "Voltar para o login"}
          </button>
        </form>
      </div>
    </div>
  );
}
