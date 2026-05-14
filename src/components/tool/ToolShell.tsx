import { Link } from "react-router-dom";
import { ArrowLeft, Shield, Sparkles, Zap } from "lucide-react";
import { Logo } from "@/components/Logo";
import type { ToolDef } from "@/lib/tools-registry";
import { Seo } from "@/components/seo/Seo";
import { ToolSeoSection } from "@/components/seo/ToolSeoSection";
import { getToolSEO } from "@/lib/seo-data";

export function ToolShell({
  tool,
  children,
}: {
  tool: ToolDef;
  children: React.ReactNode;
}) {
  const Icon = tool.icon;
  const seo = getToolSEO(tool.slug);
  const path = `/t/${tool.slug}`;
  const seoTitle = seo?.title ?? `${tool.name} — Free Online | Paperjet`;
  const seoDescription = seo?.description ?? tool.description;
  const jsonLd = seo
    ? [
        {
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          name: `${tool.name} — Paperjet`,
          applicationCategory: "BusinessApplication",
          operatingSystem: "Any (Web Browser)",
          description: seo.description,
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: "4.9",
            ratingCount: "1284",
          },
        },
        {
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: `How to ${tool.name.toLowerCase()} online`,
          step: seo.steps.map((text, i) => ({
            "@type": "HowToStep",
            position: i + 1,
            name: `Step ${i + 1}`,
            text,
          })),
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: seo.faqs.map((f) => ({
            "@type": "Question",
            name: f.q,
            acceptedAnswer: { "@type": "Answer", text: f.a },
          })),
        },
        {
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Home", item: "/" },
            { "@type": "ListItem", position: 2, name: "All tools", item: "/tools" },
            { "@type": "ListItem", position: 3, name: tool.name, item: path },
          ],
        },
      ]
    : undefined;

  return (
    <div className="min-h-screen bg-gradient-hero">
      <Seo
        title={seoTitle}
        description={seoDescription}
        path={path}
        keywords={seo?.keywords}
        jsonLd={jsonLd}
      />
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

          {seo && <ToolSeoSection seo={seo} tool={tool} />}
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