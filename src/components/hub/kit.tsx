import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-3xl font-semibold text-primary lg:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export function Panel({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-lg border border-border bg-card ${className}`}>
      <div className="flex items-center justify-between border-b border-border px-5 py-3">
        <h2 className="text-lg font-semibold text-primary">{title}</h2>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Stat({
  label,
  value,
  hint,
  icon: Icon,
  tone = "default",
  onClick,
  emphasis = false,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: LucideIcon;
  tone?: "default" | "copper" | "danger";
  onClick?: () => void;
  emphasis?: boolean;
}) {
  const toneCls = emphasis
    ? "text-amber-950 dark:text-amber-100"
    : tone === "copper"
      ? "text-copper"
      : tone === "danger"
        ? "text-destructive"
        : "text-primary";
  const cls = `@container min-w-0 w-full rounded-lg border p-4 text-left ${emphasis ? "border-amber-400 bg-amber-50 shadow-md ring-1 ring-amber-300/60 dark:border-amber-600 dark:bg-amber-950/30 dark:ring-amber-700/50" : "border-border bg-card"} ${onClick ? "cursor-pointer transition-shadow hover:shadow-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" : ""}`;
  const content = (
    <>
      <span className="flex items-start justify-between gap-2">
        <span
          className={`min-w-0 text-xs font-medium uppercase tracking-wide ${emphasis ? "text-amber-950 dark:text-amber-100" : "text-muted-foreground"}`}
        >
          {label}
        </span>
        <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${toneCls}`} />
      </span>
      <span
        className={`mt-2 block max-w-full whitespace-normal font-display font-semibold leading-tight tabular-nums [font-size:clamp(1.125rem,11cqi,1.875rem)] [overflow-wrap:anywhere] ${toneCls}`}
      >
        {value}
      </span>
      {hint && <span className="mt-2 block text-xs text-muted-foreground">{hint}</span>}
      {onClick && (
        <span className={`mt-3 block text-xs font-semibold ${toneCls}`}>Ver prazos de hoje →</span>
      )}
    </>
  );
  return onClick ? (
    <button
      type="button"
      aria-label={label}
      aria-haspopup="dialog"
      onClick={onClick}
      className={cls}
    >
      {content}
    </button>
  ) : (
    <div className={cls}>{content}</div>
  );
}

export function Empty({
  icon: Icon,
  title,
  text,
  action,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border px-6 py-10 text-center">
      <Icon className="h-8 w-8 text-copper" />
      <p className="mt-3 font-medium text-foreground">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Btn({
  children,
  variant = "primary",
  icon: Icon,
}: {
  children: ReactNode;
  variant?: "primary" | "outline" | "copper";
  icon?: LucideIcon;
}) {
  const v = {
    primary: "bg-primary text-primary-foreground hover:bg-primary/90",
    copper: "bg-copper text-copper-foreground hover:bg-copper/90",
    outline: "border border-input bg-card text-foreground hover:bg-muted",
  }[variant];
  return (
    <button
      type="button"
      className={`inline-flex items-center gap-2 rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${v}`}
    >
      {Icon && <Icon className="h-4 w-4" />}
      {children}
    </button>
  );
}

export function Pending({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-md border border-accent bg-accent/50 px-4 py-3 text-sm text-accent-foreground">
      {children}
    </div>
  );
}
