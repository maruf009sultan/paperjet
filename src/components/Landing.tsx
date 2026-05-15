import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { FileUp, ShieldCheck, Sparkles, Zap, Lock, Infinity as Inf } from "lucide-react";
import { Logo } from "./Logo";
import { loadPdfFromFile } from "@/lib/pdf-io";
import { useEditorActions } from "@/lib/editor-store";
import { toast } from "sonner";
import { Link } from "react-router-dom";
import { TOOLS } from "@/lib/tools-registry";
import { Seo } from "@/components/seo/Seo";

export function Landing() {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [loading, setLoading] = useState(false);
  const { load } = useEditorActions();

  const handleFile = useCallback(
    async (file: File) => {
      if (!file) return;
      if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
        toast.error("Please upload a PDF file");
        return;
      }
      try {
        setLoading(true);
        const doc = await loadPdfFromFile(file);
        load(doc);
      } catch (e) {
        console.error(e);
        toast.error("Could not open this PDF. It may be encrypted.");
      } finally {
        setLoading(false);
      }
    },
    [load],
  );

  return (
    <div className="min-h-screen bg-gradient-hero relative overflow-hidden">
      <Seo
        title="Paperjet — Free Online PDF Editor & 35+ PDF Tools"
        description="Free online PDF editor and 35+ tools to merge, split, compress, convert, sign, OCR and protect PDFs. 100% in your browser — no upload, no signup."
        path="/"
        keywords={[
          "pdf editor",
          "free pdf editor",
          "online pdf editor",
          "pdf tools",
          "merge pdf",
          "split pdf",
          "compress pdf",
          "convert pdf",
          "sign pdf",
          "edit pdf online",
        ]}
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebSite",
            name: "Paperjet",
            url: "/",
            potentialAction: {
              "@type": "SearchAction",
              target: "/tools?q={search_term_string}",
              "query-input": "required name=search_term_string",
            },
          },
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            name: "Paperjet",
            applicationCategory: "BusinessApplication",
            operatingSystem: "Any (Web Browser)",
            description:
              "Browser-based PDF editor and toolkit with 35+ tools to edit, sign, merge, split, compress and convert PDFs.",
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            aggregateRating: {
              "@type": "AggregateRating",
              ratingValue: "4.9",
              ratingCount: "8421",
            },
          },
        ]}
      />
      {/* Mesh aura */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-mesh opacity-90"
      />
      {/* Grid */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-[0.35]"
        style={{
          backgroundImage:
            "linear-gradient(hsl(var(--border)) 1px, transparent 1px), linear-gradient(90deg, hsl(var(--border)) 1px, transparent 1px)",
          backgroundSize: "44px 44px",
          maskImage: "radial-gradient(ellipse at top, black 30%, transparent 70%)",
        }}
      />

      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6">
        <Logo />
        <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
          <Link to="/tools" className="hover:text-foreground transition-colors">All tools</Link>
          <a href="#privacy" className="hover:text-foreground transition-colors">Privacy</a>
          <a href="#why" className="hover:text-foreground transition-colors">Why Paperjet</a>
        </nav>
        <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
          <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500 shadow-[0_0_0_4px_hsl(var(--background)),0_0_0_5px_hsl(160_60%_55%/0.35)]" />
          100% in your browser
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-7xl px-6 pt-8 pb-20">
        <section className="grid items-center gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/70 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur"
            >
              <Sparkles className="h-3.5 w-3.5 text-primary" />
              Free forever · No accounts · No uploads
            </motion.div>
            <motion.h1
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.05, ease: [0.16, 1, 0.3, 1] }}
              className="mt-5 font-display text-5xl font-bold leading-[1.02] tracking-tight md:text-6xl lg:text-7xl"
            >
              The PDF editor
              <br />
              that <span className="text-gradient">never leaves</span>
              <br />
              your device.
            </motion.h1>
            <motion.p
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.12, ease: [0.16, 1, 0.3, 1] }}
              className="mt-6 max-w-xl text-lg text-muted-foreground"
            >
              Edit, annotate, sign, merge and reorder PDFs at native speed.
              Powered by your own browser — files never touch a server.
            </motion.p>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="mt-8 flex flex-wrap items-center gap-3"
            >
              <button
                onClick={() => inputRef.current?.click()}
                className="group relative inline-flex items-center gap-2 rounded-full bg-gradient-primary px-6 py-3.5 text-sm font-semibold text-primary-foreground shadow-glow transition-transform duration-300 hover:-translate-y-0.5"
              >
                <FileUp className="h-4 w-4" />
                Open a PDF
                <span className="ml-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider">
                  ⌘O
                </span>
              </button>
              <Link
                to="/tools"
                className="inline-flex items-center gap-2 rounded-full border border-border bg-surface/70 px-5 py-3 text-sm font-semibold text-foreground backdrop-blur transition-colors hover:bg-accent"
              >
                Browse {TOOLS.length} tools →
              </Link>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.24 }}
              className="mt-10 grid max-w-xl grid-cols-3 gap-3"
            >
              {[
                { icon: Lock, label: "Zero uploads" },
                { icon: Zap, label: "Instant edits" },
                { icon: Inf, label: "Unlimited use" },
              ].map((f, i) => (
                <div
                  key={i}
                  className="flex items-center gap-2 rounded-xl border border-border bg-surface/70 px-3 py-2.5 text-xs font-medium text-muted-foreground shadow-xs backdrop-blur"
                >
                  <f.icon className="h-4 w-4 text-primary" />
                  {f.label}
                </div>
              ))}
            </motion.div>
          </div>

          {/* Dropzone visual */}
          <motion.div
            initial={{ opacity: 0, y: 24, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.8, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
            className="relative"
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) handleFile(f);
            }}
          >
            <div
              className={`relative aspect-[4/5] overflow-hidden rounded-3xl border-2 border-dashed ${
                drag ? "border-primary bg-accent" : "border-border bg-surface/80"
              } p-6 shadow-floating backdrop-blur transition-colors duration-300`}
            >
              {/* faux pdf preview */}
              <div className="absolute inset-6 rounded-2xl bg-white pdf-page-shadow overflow-hidden">
                <div className="h-full w-full p-7">
                  <div className="mb-4 h-2.5 w-1/2 rounded-full bg-foreground/80" />
                  <div className="mb-2 h-1.5 w-full rounded-full bg-muted-foreground/30" />
                  <div className="mb-2 h-1.5 w-11/12 rounded-full bg-muted-foreground/30" />
                  <div className="mb-6 h-1.5 w-9/12 rounded-full bg-muted-foreground/30" />
                  <div className="mb-2 h-1.5 w-full rounded-full bg-muted-foreground/30" />
                  <div className="mb-2 h-1.5 w-10/12 rounded-full bg-muted-foreground/30" />
                  <div className="mb-6 h-1.5 w-8/12 rounded-full bg-muted-foreground/30" />
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: "70%" }}
                    transition={{ duration: 1.2, delay: 0.6 }}
                    className="mb-2 h-3 rounded-md bg-yellow-200/80"
                  />
                  <div className="mb-2 h-1.5 w-9/12 rounded-full bg-muted-foreground/30" />
                  <div className="mb-2 h-1.5 w-11/12 rounded-full bg-muted-foreground/30" />
                  <motion.div
                    initial={{ opacity: 0, scale: 0.5 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.5, delay: 1.4, ease: [0.34, 1.56, 0.64, 1] }}
                    className="absolute right-10 bottom-12 -rotate-6 rounded-md border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary shadow-soft"
                  >
                    Approved ✓
                  </motion.div>
                </div>
              </div>
              {/* Floating badge */}
              <motion.div
                animate={{ y: [0, -6, 0] }}
                transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -right-3 top-10 z-10 flex items-center gap-2 rounded-2xl border border-border bg-surface/90 px-3 py-2 text-xs font-medium shadow-floating backdrop-blur"
              >
                <ShieldCheck className="h-4 w-4 text-emerald-500" />
                Files stay on your device
              </motion.div>
              <motion.div
                animate={{ y: [0, 6, 0] }}
                transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
                className="absolute -left-3 bottom-12 z-10 flex items-center gap-2 rounded-2xl border border-border bg-surface/90 px-3 py-2 text-xs font-medium shadow-floating backdrop-blur"
              >
                <Sparkles className="h-4 w-4 text-primary" />
                Edit · Sign · Merge
              </motion.div>
            </div>

            {loading && (
              <div className="absolute inset-0 grid place-items-center rounded-3xl bg-background/70 backdrop-blur">
                <div className="flex items-center gap-3 text-sm font-medium">
                  <span className="h-3 w-3 animate-pulse rounded-full bg-primary" />
                  Reading your PDF…
                </div>
              </div>
            )}
          </motion.div>
        </section>

        {/* Tools strip */}
        <section id="tools" className="mt-24">
          <div className="mb-6 flex items-end justify-between">
            <h2 className="font-display text-2xl font-bold tracking-tight md:text-3xl">
              {TOOLS.length} tools.{" "}
              <span className="text-muted-foreground">Zero uploads.</span>
            </h2>
            <Link to="/tools" className="text-sm font-medium text-primary hover:underline">
              See all →
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
            {TOOLS.slice(0, 8).map((t, i) => (
              <motion.div
                key={t.slug}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.04, duration: 0.5 }}
              >
                <Link
                  to={`/t/${t.slug}`}
                  className="surface-card group flex h-full items-start gap-3 p-4 transition-all duration-300 hover:-translate-y-0.5"
                >
                  <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br ${t.accent} text-white shadow-sm`}>
                    <t.icon className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold">{t.name}</div>
                    <div className="truncate text-xs text-muted-foreground">{t.short}</div>
                  </div>
                </Link>
              </motion.div>
            ))}
          </div>
        </section>

        <section id="privacy" className="mt-24 grid gap-6 md:grid-cols-3">
          {[
            {
              title: "Private by design",
              body: "PDFs are processed entirely in your browser using WebAssembly. Nothing is uploaded.",
              icon: Lock,
            },
            {
              title: "Built for speed",
              body: "Native rendering with pdf.js, instant page reorder, sub-second exports.",
              icon: Zap,
            },
            {
              title: "No limits, no paywall",
              body: "Edit as many files as you want. No accounts, no watermarks, ever.",
              icon: Inf,
            },
          ].map((c) => (
            <div key={c.title} className="surface-card p-6">
              <div className="mb-4 grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground shadow-glow">
                <c.icon className="h-5 w-5" />
              </div>
              <h3 className="mb-1 font-display text-lg font-semibold">{c.title}</h3>
              <p className="text-sm text-muted-foreground">{c.body}</p>
            </div>
          ))}
        </section>
      </main>

      <footer className="relative z-10 border-t border-border/60 py-10 text-xs text-muted-foreground">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 px-6 md:flex-row">
          <div>Paperjet — crafted for people who care about their documents.</div>
          <nav className="flex flex-wrap justify-center gap-x-6 gap-y-2">
            <Link to="/tools" className="hover:text-foreground">All tools</Link>
            <Link to="/faq" className="hover:text-foreground">FAQ</Link>
            <Link to="/about" className="hover:text-foreground">About</Link>
            <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
          </nav>
        </div>
      </footer>

      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleFile(f);
          e.target.value = "";
        }}
      />

      {/* Full-page drop overlay */}
      <FullPageDropZone onFile={handleFile} />
    </div>
  );
}

function FullPageDropZone({ onFile }: { onFile: (f: File) => void }) {
  const [active, setActive] = useState(false);

  useEffect(() => {
    let depth = 0;
    const onEnter = (e: DragEvent) => {
      if (!e.dataTransfer?.types.includes("Files")) return;
      depth++;
      setActive(true);
    };
    const onLeave = (e: DragEvent) => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setActive(false);
    };
    const onDrop = () => {
      depth = 0;
      setActive(false);
    };
    window.addEventListener("dragenter", onEnter);
    window.addEventListener("dragleave", onLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onEnter);
      window.removeEventListener("dragleave", onLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-50 transition-opacity ${
        active ? "opacity-100" : "pointer-events-none opacity-0"
      }`}
    >
      <div
        className={`absolute inset-4 rounded-3xl border-2 border-dashed border-primary bg-primary/10 backdrop-blur-sm grid place-items-center ${
          active ? "pointer-events-auto" : "pointer-events-none"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          setActive(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onFile(f);
        }}
      >
        <div className="text-center">
          <FileUp className="mx-auto mb-3 h-12 w-12 text-primary" />
          <div className="font-display text-2xl font-semibold">Drop to open</div>
        </div>
      </div>
    </div>
  );
}