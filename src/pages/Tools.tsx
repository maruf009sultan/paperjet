import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Logo } from "@/components/Logo";
import { CATEGORY_LABELS, TOOLS, toolsByCategory } from "@/lib/tools-registry";
import { ArrowRight } from "lucide-react";
import { Seo } from "@/components/seo/Seo";

export default function Tools() {
  const map = toolsByCategory();
  const itemListJsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Paperjet PDF tools",
    numberOfItems: TOOLS.length,
    itemListElement: TOOLS.map((t, i) => ({
      "@type": "ListItem",
      position: i + 1,
      url: `/t/${t.slug}`,
      name: t.name,
    })),
  };
  return (
    <div className="min-h-screen bg-gradient-hero">
      <Seo
        title={`All PDF Tools — ${TOOLS.length} Free Online PDF Tools | Paperjet`}
        description={`Browse ${TOOLS.length} free online PDF tools to compress, convert, merge, split, edit, sign, protect and OCR PDFs — 100% in your browser. No signup, no upload.`}
        path="/tools"
        keywords={[
          "pdf tools",
          "free pdf tools",
          "online pdf tools",
          "pdf editor",
          "pdf converter",
          "merge pdf",
          "split pdf",
          "compress pdf",
        ]}
        jsonLd={itemListJsonLd}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-mesh opacity-80"
      />
      <div className="relative">
        <header className="mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
          <Link to="/"><Logo /></Link>
          <Link
            to="/"
            className="text-sm text-muted-foreground hover:text-foreground"
          >
            ← Home
          </Link>
        </header>

        <main className="mx-auto max-w-7xl px-6 pb-24">
          <div className="mb-12 max-w-3xl">
            <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
              Every PDF tool, <span className="text-gradient">in one place</span>.
            </h1>
            <p className="mt-4 text-lg text-muted-foreground">
              {TOOLS.length} free online PDF tools to <strong>merge</strong>, <strong>split</strong>,
              <strong> compress</strong>, <strong>convert</strong>, <strong>edit</strong>,
              <strong> sign</strong>, <strong>protect</strong> and <strong>OCR</strong> PDFs —
              all running 100% inside your browser. No uploads, no signup, no watermarks.
            </p>
          </div>

          <div className="space-y-12">
            {Array.from(map.entries()).map(([cat, tools]) => (
              <section key={cat}>
                <h2 className="mb-5 font-display text-xl font-semibold tracking-tight">
                  {CATEGORY_LABELS[cat]}
                </h2>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                  {tools.map((t, i) => (
                    <motion.div
                      key={t.slug}
                      initial={{ opacity: 0, y: 12 }}
                      whileInView={{ opacity: 1, y: 0 }}
                      viewport={{ once: true }}
                      transition={{ delay: i * 0.02, duration: 0.4 }}
                    >
                      <Link
                        to={`/t/${t.slug}`}
                        className="group block h-full rounded-2xl border border-border bg-surface p-5 transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md"
                      >
                        <div className="flex items-start gap-4">
                          <div
                            className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${t.accent} text-white shadow-sm`}
                          >
                            <t.icon className="h-5 w-5" />
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between">
                              <div className="font-display text-sm font-semibold">
                                {t.name}
                              </div>
                              <ArrowRight className="h-4 w-4 text-muted-foreground opacity-0 transition-all group-hover:translate-x-0.5 group-hover:opacity-100" />
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                              {t.short}
                            </div>
                          </div>
                        </div>
                      </Link>
                    </motion.div>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </main>
        <footer className="border-t border-border/60 py-8 text-xs text-muted-foreground">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-6 md:flex-row">
            <div>© Paperjet — Browser-native PDF toolkit.</div>
            <nav className="flex gap-5">
              <Link to="/faq" className="hover:text-foreground">FAQ</Link>
              <Link to="/about" className="hover:text-foreground">About</Link>
              <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
            </nav>
          </div>
        </footer>
      </div>
    </div>
  );
}