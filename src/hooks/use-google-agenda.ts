import { useQuery } from "@tanstack/react-query";
import { consultarAgendaGoogle } from "@/lib/google-calendar.functions";
import type { PeriodoGoogle } from "@/lib/google-calendar";
import { OFFICE_CALENDAR_ID } from "@/lib/google-calendar-config";
export function useGoogleAgenda(periodo: PeriodoGoogle) {
  return useQuery({
    queryKey: ["google-agenda", OFFICE_CALENDAR_ID, periodo.inicio, periodo.fim],
    staleTime: 60000,
    retry: false,
    refetchOnWindowFocus: true,
    queryFn: () => consultarAgendaGoogle({ data: periodo }),
  });
}
