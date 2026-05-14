import { Check, ChevronDown } from "lucide-react";
import type { ToolSEO } from "@/lib/seo-data";
import type { ToolDef } from "@/lib/tools-registry";

/**
 * Rich keyword-targeted SEO content rendered below each tool.
 * Includes intro, benefits, how-to steps and FAQ.
 * Real <h2>/<h3>, ordered lists and <details> for FAQ — crawlable HTML.
 */
export function ToolSeoSection({ seo, tool }: { seo: ToolSEO; tool: ToolDef }) {
  return (
    <section className="mt-12 space-y-12 text-sm leading-relaxed">
      <div>
        <h2 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
          {tool.name} online — {tool.short.toLowerCase()}
        </h2>
        <p className="mt-3 max-w-3xl text-base text-muted-foreground">{seo.intro}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {seo.benefits.map((b) => (
          <div
            key={b}
            className="flex items-start gap-3 rounded-2xl border border-border bg-surface/70 p-4 backdrop-blur"
          >
            <div className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Check className="h-3.5 w-3.5" />
            </div>
            <p className="text-sm text-foreground">{b}</p>
          </div>
        ))}
      </div>

      <div>
        <h2 className="font-display text-xl font-bold tracking-tight md:text-2xl">
          How to {tool.name.toLowerCase()} in 3 steps
        </h2>
        <ol className="mt-5 space-y-4">
          {seo.steps.map((step, i) => (
            <li key={step} className="flex items-start gap-4">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-gradient-primary text-xs font-bold text-primary-foreground shadow-glow">
                {i + 1}
              </span>
              <p className="pt-0.5 text-base text-foreground/90">{step}</p>
            </li>
          ))}
        </ol>
      </div>

      <div>
        <h2 className="font-display text-xl font-bold tracking-tight md:text-2xl">
          Frequently asked questions
        </h2>
        <div className="mt-4 divide-y divide-border rounded-2xl border border-border bg-surface/70 backdrop-blur">
          {seo.faqs.map((f) => (
            <details key={f.q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
              <summary className="flex cursor-pointer items-center justify-between gap-4 text-left">
                <h3 className="font-display text-base font-semibold tracking-tight">{f.q}</h3>
                <ChevronDown className="h-4 w-4 text-muted-foreground transition-transform group-open:rotate-180" />
              </summary>
              <p className="mt-3 text-sm text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}