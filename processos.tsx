import { createFileRoute } from "@tanstack/react-router";
import { ProcessosWorkspace } from "@/components/hub/processos/ProcessosWorkspace";

export const Route = createFileRoute("/_authenticated/processos")({
  head: () => ({ meta: [{ title: "Processos · Bronzeado Advocacia | Hub" }] }),
  validateSearch: (search: Record<string, unknown>): { processo?: string } =>
    typeof search["processo"] === "string" ? { processo: search["processo"] } : {},
  component: Page,
});
function Page() {
  const { processo } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <ProcessosWorkspace
      initialId={processo}
      onCloseInitial={() => void navigate({ search: {}, replace: true })}
    />
  );
}
