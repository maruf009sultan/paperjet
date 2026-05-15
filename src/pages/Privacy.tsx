import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/seo/Seo";

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-gradient-hero">
      <Seo
        title="Privacy Policy — How Paperjet Protects Your PDFs"
        description="Paperjet processes PDFs entirely in your browser. No uploads, no tracking pixels, no document storage. Read the full privacy policy."
        path="/privacy"
        keywords={["paperjet privacy", "pdf editor privacy", "no upload pdf", "private pdf tools"]}
      />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/"><Logo /></Link>
        <nav className="flex gap-5 text-sm text-muted-foreground">
          <Link to="/tools" className="hover:text-foreground">Tools</Link>
          <Link to="/faq" className="hover:text-foreground">FAQ</Link>
          <Link to="/about" className="hover:text-foreground">About</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-24 prose prose-invert">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Privacy by design</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Paperjet is built so your documents stay yours. This page explains exactly what we do — and don't — with your data.
        </p>

        <Section title="What leaves your device">
          Nothing about your PDFs. Every tool — merge, split, compress, convert, sign, OCR, redact — runs in your browser using
          WebAssembly. The file you drop never touches a Paperjet server.
        </Section>
        <Section title="What we collect">
          We collect anonymous, aggregated traffic counts (page views, referrer, device type) so we know which tools to improve.
          We never log file names, file contents, IP addresses linked to documents, or signatures.
        </Section>
        <Section title="Cookies">
          Paperjet uses one local-storage entry to remember your saved signatures and recent settings. There are no third-party
          advertising cookies and no cross-site trackers.
        </Section>
        <Section title="Children">
          Paperjet is suitable for general audiences and complies with COPPA and GDPR principles for minors — no behavioral
          profiles are built.
        </Section>
        <Section title="Contact">
          Questions? Email privacy@paperjet.app and we'll respond within 5 business days.
        </Section>
      </main>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="font-display text-2xl font-semibold">{title}</h2>
      <p className="mt-3 text-base leading-relaxed text-muted-foreground">{children}</p>
    </section>
  );
}