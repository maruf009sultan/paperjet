import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/seo/Seo";
import { TOOLS } from "@/lib/tools-registry";

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-gradient-hero">
      <Seo
        title="About Paperjet — The Browser-Native PDF Editor"
        description="Paperjet is a free, browser-native PDF editor and toolkit. Learn how we build fast, private PDF tools that beat the desktop standard."
        path="/about"
        keywords={["about paperjet", "browser pdf editor", "free pdf editor", "private pdf tools"]}
      />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/"><Logo /></Link>
        <nav className="flex gap-5 text-sm text-muted-foreground">
          <Link to="/tools" className="hover:text-foreground">Tools</Link>
          <Link to="/faq" className="hover:text-foreground">FAQ</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-24">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">
          A PDF toolkit that <span className="text-gradient">respects you</span>.
        </h1>
        <p className="mt-6 text-lg text-muted-foreground">
          Paperjet started with a simple frustration: every "free PDF tool" online demands an upload, hides a paywall after one
          export, or watermarks your work. We rebuilt the entire stack — rendering, encryption, OCR, conversion — to run inside
          your browser using WebAssembly. The result is {TOOLS.length}+ tools that are faster, private by default and free
          forever.
        </p>

        <h2 className="mt-12 font-display text-2xl font-semibold">Principles</h2>
        <ul className="mt-4 space-y-3 text-base text-muted-foreground">
          <li><strong className="text-foreground">Local first.</strong> Your file is processed where it already is — on your device.</li>
          <li><strong className="text-foreground">Zero friction.</strong> No accounts, no email walls, no plan tiers.</li>
          <li><strong className="text-foreground">Real fidelity.</strong> Vector-perfect compression, native AcroForms, true OCR.</li>
          <li><strong className="text-foreground">Universal.</strong> Works on Mac, Windows, Linux, ChromeOS, iOS and Android.</li>
        </ul>

        <h2 className="mt-12 font-display text-2xl font-semibold">What you can do today</h2>
        <p className="mt-3 text-base text-muted-foreground">
          Edit pages and add annotations, fill and sign forms, redact sensitive text, run OCR on scans, convert to and from
          Word/Excel/PowerPoint/Images, password-protect or unlock PDFs and much more.
        </p>
        <Link
          to="/tools"
          className="mt-8 inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90"
        >
          See all {TOOLS.length} tools →
        </Link>
      </main>
    </div>
  );
}