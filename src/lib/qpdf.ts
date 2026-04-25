// Real PDF encryption / decryption via QPDF compiled to WebAssembly.
// Runs entirely in the browser — no upload, no server.
import qpdfFactory, { type QpdfInstance } from "@neslinesli93/qpdf-wasm";

let _instance: Promise<QpdfInstance> | null = null;

function getQpdf(): Promise<QpdfInstance> {
  if (!_instance) {
    _instance = qpdfFactory({ locateFile: () => "/qpdf.wasm" });
  }
  return _instance;
}

async function runQpdf(args: string[], inputs: { name: string; data: Blob }[], outName: string): Promise<Uint8Array> {
  const qpdf = await getQpdf();
  const inDir = "/in";
  const outDir = "/out";
  try { qpdf.FS.mkdir(inDir); } catch {}
  try { qpdf.FS.mkdir(outDir); } catch {}
  qpdf.FS.mount(qpdf.WORKERFS, { blobs: inputs }, inDir);
  const code = qpdf.callMain(args);
  if (code !== 0 && code !== 3) {
    qpdf.FS.unmount(inDir);
    throw new Error(`qpdf exited with code ${code}`);
  }
  const out = qpdf.FS.readFile(`${outDir}/${outName}`);
  qpdf.FS.unmount(inDir);
  return out;
}

/** Encrypt a PDF with AES-256, owner+user passwords, and access flags. */
export async function encryptPdf(
  bytes: Uint8Array,
  opts: {
    userPassword: string;
    ownerPassword?: string;
    allowPrint?: boolean;
    allowCopy?: boolean;
    allowModify?: boolean;
  },
): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const owner = opts.ownerPassword || opts.userPassword;
  const args = [
    "--encrypt",
    opts.userPassword,
    owner,
    "256",
    `--print=${opts.allowPrint ? "full" : "none"}`,
    `--modify=${opts.allowModify ? "all" : "none"}`,
    `--extract=${opts.allowCopy ? "y" : "n"}`,
    "--",
    "/in/input.pdf",
    "/out/output.pdf",
  ];
  return runQpdf(args, [{ name: "input.pdf", data: blob }], "output.pdf");
}

/** Decrypt a password-protected PDF using qpdf (lossless). */
export async function decryptPdf(bytes: Uint8Array, password: string): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const args = [
    `--password=${password}`,
    "--decrypt",
    "/in/input.pdf",
    "/out/output.pdf",
  ];
  return runQpdf(args, [{ name: "input.pdf", data: blob }], "output.pdf");
}

/** Lossless linearisation — improves load speed without re-rasterising. */
export async function linearizePdf(bytes: Uint8Array): Promise<Uint8Array> {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  return runQpdf(
    ["--linearize", "/in/input.pdf", "/out/output.pdf"],
    [{ name: "input.pdf", data: blob }],
    "output.pdf",
  );
}