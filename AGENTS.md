<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- App shell (sidebar + topbar) lives in src/components/hub/AppShell.tsx and wraps <Outlet /> in __root; module pages are top-level routes. Why: one shared layout for all internal modules.
- Follow roadmap.md stage order from the user's spec; never show simulated data or integrations as real. Why: spec requires honest "Conexão pendente" states.
- Future Google Calendar operations must use OFFICE_CALENDAR_ID from src/lib/google-calendar-config.ts and reject caller-supplied calendar selection. Why: the app must target only the administrator-selected office calendar, while OAuth connection permissions remain account-scoped.
- All app pages live under src/routes/_authenticated/ (no public pages except /auth and /reset-password); public signup is disabled and users are created by an admin. Why: internal invite-only office tool.
- Roles live in public.user_roles (app_role: admin, advogado) checked via has_role(); the first created user becomes admin by trigger, later ones advogado. Why: avoid privilege escalation and allow future invites.
- Managed agenda reminder jobs use /api/public/cron/agenda-notificacoes with authenticateCronRequest before the existing sender; preserve the legacy /api/cron route. Why: native schedules require the public callback prefix without weakening Hub authentication.

- All pop-up alerts flow through hub_notificacoes: each cron cycle first turns today's Google-only Agenda Jurídica events into owner reminders (hub_push_lembretes_google), then hub_push_reservar creates Hub appointment reminders and pushes every new unread notice to each registered device; push payloads carry no titles or client names, and the service worker always shows something. Why: one source for bell and pop-ups, lock screens must not expose client data, and iOS revokes push for silent messages.
- Server code never calls fetch as a method of another object (`d.fetcher(...)`); pass `(i, o) => fetch(i, o)` and call it unbound. Why: the Worker runtime throws "Illegal invocation" before the request leaves, which silently broke Google saves.
- Client/process deletion goes through excluirRegistro in src/lib/exclusao.ts: server-side hub_impedimentos_exclusao check first, then remove private storage files, then delete the row (owner-only RLS). Why: linked deadlines, appointments and finances must never be lost, and Storage files are not removed by SQL cascades.
- Personal checklist rows (checklist_itens) are visible only to their owner via RLS on usuario_id = auth.uid(), with no admin override; the trigger forces usuario_id on insert. Why: each profile's checklist is private.
- Owner SELECT policies must check the row's owner column directly before shared-access helpers. Why: STABLE helpers querying the table cannot see a new row during INSERT RETURNING.
- Run tests/cadastros_e2e.py after obtaining a Lovable self session for database save regressions. Why: real INSERT RETURNING and RLS behavior cannot be reproduced with mocked clients; the test cleans up uniquely named fictitious rows.
