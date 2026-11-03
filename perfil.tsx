import { createFileRoute } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { initials, useProfile } from "@/hooks/use-profile";
import { PageHeader, Panel } from "@/components/hub/kit";

export const Route = createFileRoute("/_authenticated/perfil")({
  head: () => ({
    meta: [
      { title: "Meu perfil · Bronzeado Advocacia | Hub" },
      { name: "description", content: "Dados profissionais do usuário." },
      { property: "og:title", content: "Meu perfil · Bronzeado Advocacia | Hub" },
      { property: "og:description", content: "Dados profissionais do usuário." },
    ],
  }),
  component: Perfil,
});

const UFS =
  "AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO".split(" ");
const cls =
  "w-full rounded-md border border-input bg-background px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring/40";

function Field({
  label,
  err,
  children,
}: {
  label: string;
  err?: string | undefined;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5 text-sm">
      <span className="font-medium">{label}</span>
      {children}
      {err && <span className="block text-xs text-destructive">{err}</span>}
    </label>
  );
}

function Perfil() {
  const qc = useQueryClient();
  const { data, isLoading, error } = useProfile();
  const [f, setF] = useState({ nome_completo: "", telefone: "", oab_numero: "000", oab_uf: "PB" });
  const [errs, setErrs] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const p = data?.profile;
    if (p)
      setF({
        nome_completo: p.nome_completo,
        telefone: p.telefone ?? "",
        oab_numero: p.oab_numero?.trim() || "000",
        oab_uf: p.oab_uf?.trim() || "PB",
      });
  }, [data?.profile]);

  if (isLoading) return <p className="text-sm text-muted-foreground">Carregando perfil…</p>;
  if (error || !data?.profile)
    return <p className="text-sm text-destructive">Não foi possível carregar o perfil.</p>;
  const p = data.profile;

  async function save(e: FormEvent): Promise<void> {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (f.nome_completo.trim().length < 3) er["nome_completo"] = "Informe o nome completo.";
    const digits = f.telefone.replace(/\D/g, "");
    if (f.telefone && (digits.length < 10 || digits.length > 13))
      er["telefone"] = "Telefone inválido (inclua o DDD).";
    if (f.oab_numero && !f.oab_uf) er["oab_uf"] = "Selecione a UF da OAB.";
    if (f.oab_uf && !f.oab_numero)
      er["oab_numero"] = "Informe o número da OAB ou deixe a UF em branco.";
    setErrs(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({
        nome_completo: f.nome_completo.trim(),
        telefone: f.telefone.trim() || null,
        oab_numero: f.oab_numero.trim() || null,
        oab_uf: f.oab_uf || null,
      })
      .eq("id", p.id);
    setSaving(false);
    if (error) {
      toast.error("Não foi possível salvar. Tente novamente.");
      return;
    }
    toast.success("Perfil atualizado.");
    qc.invalidateQueries({ queryKey: ["meu-perfil"] });
  }

  async function upload(file: File): Promise<void> {
    if (!file.type.startsWith("image/")) {
      toast.error("Envie uma imagem (JPG ou PNG).");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("A foto deve ter até 5 MB.");
      return;
    }
    const path = `${p.id}/foto-${Date.now()}.${file.name.split(".").pop() || "jpg"}`;
    const { error } = await supabase.storage.from("fotos-perfil").upload(path, file);
    if (error) {
      toast.error("Falha ao enviar a foto.");
      return;
    }
    if (p.foto_path) await supabase.storage.from("fotos-perfil").remove([p.foto_path]);
    await supabase.from("profiles").update({ foto_path: path }).eq("id", p.id);
    toast.success("Foto atualizada.");
    qc.invalidateQueries({ queryKey: ["meu-perfil"] });
  }

  async function removePhoto() {
    if (!p.foto_path || !confirm("Remover a foto de perfil?")) return;
    await supabase.storage.from("fotos-perfil").remove([p.foto_path]);
    await supabase.from("profiles").update({ foto_path: null }).eq("id", p.id);
    qc.invalidateQueries({ queryKey: ["meu-perfil"] });
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader
        title="Meu perfil"
        subtitle={data.isAdmin ? "Administradora · acesso a todos os módulos" : "Advogado(a)"}
      />
      <Panel title="Foto">
        <div className="flex items-center gap-4">
          {data.fotoUrl ? (
            <img
              src={data.fotoUrl}
              alt="Foto de perfil"
              className="h-20 w-20 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-20 w-20 items-center justify-center rounded-full bg-accent font-display text-2xl text-accent-foreground">
              {initials(p.nome_completo, p.email)}
            </div>
          )}
          <div className="flex gap-2">
            <label className="cursor-pointer rounded-md border border-input bg-card px-3 py-2 text-sm hover:bg-muted">
              Enviar foto
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
              />
            </label>
            {p.foto_path && (
              <button
                type="button"
                onClick={removePhoto}
                className="px-3 py-2 text-sm text-destructive hover:underline"
              >
                Remover
              </button>
            )}
          </div>
        </div>
      </Panel>
      <Panel title="Dados profissionais">
        <form onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <Field err={errs["nome_completo"]} label="Nome completo">
              <input
                className={cls}
                value={f.nome_completo}
                onChange={(e) => setF({ ...f, nome_completo: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field err={errs["email"]} label="E-mail">
              <input className={`${cls} text-muted-foreground`} value={p.email} disabled />
            </Field>
          </div>
          <Field err={errs["oab_numero"]} label="Número da OAB (opcional)">
            <input
              className={cls}
              value={f.oab_numero}
              onChange={(e) => setF({ ...f, oab_numero: e.target.value })}
            />
          </Field>
          <Field err={errs["oab_uf"]} label="UF da OAB">
            <select
              className={cls}
              value={f.oab_uf}
              onChange={(e) => setF({ ...f, oab_uf: e.target.value })}
            >
              <option value="">—</option>
              {UFS.map((u) => (
                <option key={u}>{u}</option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field err={errs["telefone"]} label="Telefone">
              <input
                className={cls}
                placeholder="(11) 91234-5678"
                value={f.telefone}
                onChange={(e) => setF({ ...f, telefone: e.target.value })}
              />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <button
              disabled={saving}
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {saving ? "Salvando…" : "Salvar alterações"}
            </button>
          </div>
        </form>
      </Panel>
    </div>
  );
}
