import { Link } from "react-router-dom";
import { ArrowLeft, Shield, Sparkles, Zap } from "lucide-react";
import { Logo } from "@/components/Logo";
import type { ToolDef } from "@/lib/tools-registry";

export function ToolShell({
  tool,
  children,
}: {
  tool: ToolDef;
  children: React.ReactNode;
}) {
  const Icon = tool.icon;
  return (
    <div className="min-h-screen bg-gradient-hero">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-mesh opacity-80"
      />
      <div className="relative">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-5">
          <Link to="/" className="flex items-center gap-2 hover:opacity-80">
            <Logo />
          </Link>
          <Link
            to="/tools"
            className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted-foreground backdrop-blur hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> All tools
          </Link>
        </header>

        <main className="mx-auto max-w-5xl px-6 pb-24">
          <div className="mb-8 flex items-start gap-5">
            <div
              className={`grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br ${tool.accent} text-white shadow-glow`}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
                {tool.name}
              </h1>
              <p className="mt-1 max-w-2xl text-muted-foreground">{tool.description}</p>
            </div>
          </div>

          <div className="surface-card overflow-hidden">{children}</div>

          <div className="mt-6 grid gap-3 md:grid-cols-3">
            <Pill icon={Shield} title="Private" body="Files never leave your device." />
            <Pill icon={Zap} title="Instant" body="Powered by your browser, not a queue." />
            <Pill icon={Sparkles} title="Free forever" body="No accounts, no limits." />
          </div>
        </main>
      </div>
    </div>
  );
}

function Pill({
  icon: Icon,
  title,
  body,
}: {
  icon: any;
  title: string;
  body: string;
}) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-border bg-surface/70 p-4 backdrop-blur">
      <div className="grid h-9 w-9 place-items-center rounded-lg bg-accent text-primary">
        <Icon className="h-4 w-4" />
      </div>
      <div>
        <div className="text-sm font-semibold">{title}</div>
        <div className="text-xs text-muted-foreground">{body}</div>
      </div>
    </div>
  );
}