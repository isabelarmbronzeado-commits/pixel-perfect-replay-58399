import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Definir senha · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Defina uma nova senha de acesso." },
      { property: "og:title", content: "Definir senha · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Defina uma nova senha de acesso." },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const navigate = useNavigate();
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setErr("A senha deve ter pelo menos 8 caracteres.");
    if (pw !== pw2) return setErr("As senhas não conferem.");
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: pw });
    setLoading(false);
    if (error) return setErr("Link inválido ou expirado. Solicite um novo em “Esqueci minha senha”.");
    navigate({ to: "/", replace: true });
  }

  const cls = "w-full rounded-md border border-input bg-background px-3 py-2.5 text-sm";
  return (
    <div className="flex min-h-screen items-center justify-center px-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4">
        <h1 className="text-3xl font-semibold text-primary">Definir nova senha</h1>
        <input className={cls} type="password" placeholder="Nova senha" value={pw} onChange={(e) => setPw(e.target.value)} />
        <input className={cls} type="password" placeholder="Repita a senha" value={pw2} onChange={(e) => setPw2(e.target.value)} />
        {err && <p role="alert" className="text-sm text-destructive">{err}</p>}
        <button disabled={loading} className="w-full rounded-md bg-primary py-2.5 text-sm font-medium text-primary-foreground disabled:opacity-60">
          {loading ? "Salvando…" : "Salvar senha"}
        </button>
      </form>
    </div>
  );
}
