import { useAcesso } from "./use-acesso";
import { useQuery } from "@tanstack/react-query";
import { consultarAgendaGoogle } from "@/lib/google-calendar.functions";
import type { PeriodoGoogle } from "@/lib/google-calendar";
import { OFFICE_CALENDAR_ID } from "@/lib/google-calendar-config";
export function useGoogleAgenda(periodo: PeriodoGoogle) {
  const acesso = useAcesso();
  return useQuery({
    queryKey: ["google-agenda", acesso.data?.id, OFFICE_CALENDAR_ID, periodo.inicio, periodo.fim],
    enabled: !!acesso.data,
    staleTime: 60000,
    retry: false,
    refetchOnWindowFocus: true,
    queryFn: () =>
      acesso.data?.google
        ? consultarAgendaGoogle({ data: periodo })
        : Promise.resolve({
            ok: true as const,
            eventos: [],
            consultadoEm: new Date().toISOString(),
          }),
  });
}
