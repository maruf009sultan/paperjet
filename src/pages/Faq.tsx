import { Link } from "react-router-dom";
import { Logo } from "@/components/Logo";
import { Seo } from "@/components/seo/Seo";

const FAQS: { q: string; a: string }[] = [
  { q: "Is Paperjet really free?", a: "Yes. Every PDF tool on Paperjet is 100% free with no signup, no watermark, no daily limit and no hidden upsell." },
  { q: "Are my PDF files uploaded to a server?", a: "No. Paperjet runs entirely in your browser using WebAssembly. Files never leave your device, which is why it works offline once loaded." },
  { q: "Do I need to create an account?", a: "No account is required. Open a tool, drop your PDF, get the result." },
  { q: "Does Paperjet work on mobile?", a: "Yes. Every tool — including the PDF scanner that uses your camera — works on iOS and Android browsers." },
  { q: "Can I edit a scanned PDF?", a: "Run the OCR tool first to recognize the text layer, then open the file in the editor to edit it like a normal PDF." },
  { q: "How big a PDF can I process?", a: "There is no hard upload limit because nothing is uploaded. The practical ceiling is your device's RAM — most laptops handle 500+ MB PDFs comfortably." },
  { q: "Is Paperjet safe for confidential documents?", a: "Yes. Because processing is local, contracts, IDs and medical records never reach a third-party server. For shared devices, also clear your browser cache." },
  { q: "Can I use Paperjet commercially?", a: "Yes. Both personal and commercial use are free. There are no per-seat or per-document fees." },
  { q: "Which file formats are supported?", a: "PDF, DOCX, XLSX, CSV, PPTX, JPG, PNG, WEBP, HTML and TXT — both as input and output across the toolkit." },
  { q: "Does the PDF compressor reduce quality?", a: "It uses smart re-encoding that targets duplicate objects and image streams. Text stays sharp; images keep visible quality while shrinking 40–90%." },
  { q: "Are e-signatures legally valid?", a: "Electronic signatures are recognized under the US ESIGN Act and EU eIDAS regulation. For high-risk documents check local rules." },
  { q: "Why does Paperjet say it works offline?", a: "Once the page loads, all logic runs client-side. You can disconnect from the internet and tools still work." },
];

export default function FaqPage() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
  return (
    <div className="min-h-screen bg-gradient-hero">
      <Seo
        title="PDF Tools FAQ — Common Questions Answered | Paperjet"
        description="Answers to common questions about Paperjet's free online PDF tools — privacy, file size, supported formats, OCR, e-signatures and more."
        path="/faq"
        keywords={["pdf tools faq", "paperjet faq", "pdf editor questions", "is paperjet safe"]}
        jsonLd={jsonLd}
      />
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6">
        <Link to="/"><Logo /></Link>
        <nav className="flex gap-5 text-sm text-muted-foreground">
          <Link to="/tools" className="hover:text-foreground">All tools</Link>
          <Link to="/about" className="hover:text-foreground">About</Link>
          <Link to="/privacy" className="hover:text-foreground">Privacy</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-3xl px-6 pb-24">
        <h1 className="font-display text-4xl font-bold tracking-tight md:text-5xl">Frequently asked questions</h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Everything you might wonder before trusting Paperjet with your PDFs — privacy, performance, formats and limits.
        </p>
        <div className="mt-10 space-y-4">
          {FAQS.map((f) => (
            <details key={f.q} className="group rounded-2xl border border-border bg-surface/70 p-5 backdrop-blur">
              <summary className="cursor-pointer list-none text-base font-semibold">
                {f.q}
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </div>
        <div className="mt-12 rounded-2xl border border-border bg-surface/70 p-6 text-sm text-muted-foreground">
          Still curious? <Link to="/tools" className="text-primary underline">Browse the toolkit</Link> or open a PDF on the <Link to="/" className="text-primary underline">homepage</Link> to try the editor.
        </div>
      </main>
    </div>
  );
}