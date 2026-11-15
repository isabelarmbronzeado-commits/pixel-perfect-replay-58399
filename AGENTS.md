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

- All pop-up alerts flow through hub_notificacoes: the cron sender (hub_push_reservar) creates appointment reminders there and pushes every new unread notice to each registered device; push payloads carry no titles or client names. Why: one source for bell and pop-ups, and lock screens must not expose client data.
