import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Copy, Download, Link2, Loader2, Radio, ShieldCheck, Wifi } from "lucide-react";
import Peer, { type DataConnection } from "peerjs";
import { Dropzone } from "../Dropzone";
import { downloadBlob } from "@/lib/pdf-engine";

/**
 * Real peer-to-peer share via WebRTC (PeerJS public broker).
 * The file is never uploaded to a server — only the room id passes through
 * the broker for SDP signaling. Bytes flow browser ↔ browser, end-to-end DTLS encrypted.
 */

type Mode = "send" | "receive" | null;
const CHUNK = 64 * 1024;

function newRoomCode() {
  // Short human-friendly code, namespaced so we don't collide on the broker.
  const a = "ACDEFGHJKLMNPQRSTUVWXYZ23456789"; // no I/O/0/1
  let s = "";
  for (let i = 0; i < 6; i++) s += a[Math.floor(Math.random() * a.length)];
  return `paperjet-${s.slice(0, 3)}-${s.slice(3)}`;
}

export default function ShareTool() {
  const [mode, setMode] = useState<Mode>(null);

  // Sender state
  const [file, setFile] = useState<File | null>(null);
  const [room, setRoom] = useState("");
  const [status, setStatus] = useState("");
  const [peers, setPeers] = useState(0);
  const [sending, setSending] = useState(false);
  const [progress, setProgress] = useState(0);
  const peerRef = useRef<Peer | null>(null);

  // Receiver state
  const [joinCode, setJoinCode] = useState("");
  const [joining, setJoining] = useState(false);
  const [received, setReceived] = useState<{ name: string; size: number; mime: string } | null>(null);
  const [recvProgress, setRecvProgress] = useState(0);
  const recvBufRef = useRef<ArrayBuffer[]>([]);

  useEffect(() => {
    return () => { peerRef.current?.destroy(); };
  }, []);

  /* -------- Sender: host a room and stream to anyone who joins -------- */
  const host = async (f: File) => {
    setFile(f);
    const id = newRoomCode();
    setRoom(id); setStatus("Connecting to relay…"); setPeers(0); setProgress(0);
    const peer = new Peer(id, { debug: 1 });
    peerRef.current = peer;

    peer.on("open", () => setStatus("Waiting for receiver to join…"));
    peer.on("error", (err) => {
      console.error(err);
      if (String(err?.type) === "unavailable-id") toast.error("Room id taken — refresh to try another.");
      else toast.error("Signaling error: " + (err.message || err.type));
      setStatus("Disconnected");
    });
    peer.on("connection", (conn) => {
      setPeers((n) => n + 1);
      setStatus(`Receiver connected — sending ${f.name}…`);
      conn.on("open", () => sendFile(conn, f));
      conn.on("close", () => setStatus("Receiver disconnected. Room still open."));
    });
  };

  const sendFile = async (conn: DataConnection, f: File) => {
    setSending(true); setProgress(0);
    conn.send({ kind: "meta", name: f.name, size: f.size, mime: f.type || "application/octet-stream" });
    const total = f.size;
    let sent = 0;
    for (let off = 0; off < total; off += CHUNK) {
      const buf = await f.slice(off, off + CHUNK).arrayBuffer();
      conn.send({ kind: "chunk", data: buf });
      sent += buf.byteLength;
      setProgress(sent / total);
      // Yield so UI can paint
      if (off % (CHUNK * 8) === 0) await new Promise((r) => setTimeout(r));
    }
    conn.send({ kind: "done" });
    setStatus("Sent! You can keep the room open for more receivers.");
    setSending(false);
  };

  /* -------- Receiver: connect to a room and assemble file -------- */
  const join = async () => {
    const id = joinCode.trim();
    if (!id) return;
    setJoining(true); setReceived(null); setRecvProgress(0);
    recvBufRef.current = [];
    const peer = new Peer(undefined as any, { debug: 1 });
    peerRef.current = peer;
    peer.on("open", () => {
      const conn = peer.connect(id, { reliable: true });
      let meta: { name: string; size: number; mime: string } | null = null;
      let recvBytes = 0;
      conn.on("open", () => setStatus("Connected — waiting for file…"));
      conn.on("data", (msg: any) => {
        if (msg.kind === "meta") {
          meta = msg;
          setStatus(`Receiving ${meta!.name}…`);
        } else if (msg.kind === "chunk") {
          recvBufRef.current.push(msg.data);
          recvBytes += msg.data.byteLength;
          if (meta) setRecvProgress(recvBytes / meta.size);
        } else if (msg.kind === "done" && meta) {
          const blob = new Blob(recvBufRef.current, { type: meta.mime });
          downloadBlob(blob, meta.name, meta.mime);
          setReceived(meta);
          setStatus("Done — file saved.");
          recvBufRef.current = [];
        }
      });
      conn.on("error", () => toast.error("Transfer error."));
    });
    peer.on("error", (err) => {
      toast.error(err.type === "peer-unavailable" ? "Room not found. Check the code." : err.message || err.type);
      setJoining(false);
    });
  };

  const copy = async () => { await navigator.clipboard.writeText(room); toast.success("Room code copied."); };
  const copyLink = async () => {
    const link = `${location.origin}/t/share?room=${encodeURIComponent(room)}`;
    await navigator.clipboard.writeText(link); toast.success("Share link copied.");
  };

  /* -------- UI -------- */
  if (!mode) return (
    <div className="grid gap-4 p-6 sm:grid-cols-2">
      <button onClick={() => setMode("send")}
        className="group rounded-2xl border border-border bg-canvas/40 p-6 text-left transition hover:border-primary hover:bg-primary/5">
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-gradient-primary text-primary-foreground"><Radio className="h-5 w-5" /></div>
        <div className="font-display text-lg font-semibold">Send a file</div>
        <p className="mt-1 text-sm text-muted-foreground">Open a private room. Anyone with the code receives your file directly — peer-to-peer, end-to-end encrypted.</p>
      </button>
      <button onClick={() => setMode("receive")}
        className="group rounded-2xl border border-border bg-canvas/40 p-6 text-left transition hover:border-primary hover:bg-primary/5">
        <div className="mb-3 grid h-11 w-11 place-items-center rounded-xl bg-gradient-primary text-primary-foreground"><Download className="h-5 w-5" /></div>
        <div className="font-display text-lg font-semibold">Receive a file</div>
        <p className="mt-1 text-sm text-muted-foreground">Paste a room code from the sender. The file streams straight into your browser.</p>
      </button>
    </div>
  );

  if (mode === "send") return (
    <div>
      <div className="flex items-center gap-2 px-6 pt-4 text-xs">
        <button onClick={() => { peerRef.current?.destroy(); setMode(null); setFile(null); setRoom(""); }}
          className="text-muted-foreground hover:text-foreground">← back</button>
      </div>
      {!file ? (
        <Dropzone accept="*" onFiles={(f) => host(f[0])} />
      ) : (
        <div className="m-6 space-y-4 rounded-2xl border border-border bg-canvas/40 p-6">
          <div className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-primary text-primary-foreground"><Wifi className="h-5 w-5" /></div>
            <div className="min-w-0 flex-1">
              <div className="truncate font-display font-semibold">{file.name}</div>
              <div className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(0)} KB · {peers} receiver{peers === 1 ? "" : "s"} connected</div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400"><ShieldCheck className="h-3 w-3" /> E2E encrypted</span>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Room code · share this with the receiver</label>
            <div className="flex gap-2">
              <input readOnly value={room} className="flex-1 rounded-lg border border-input bg-surface px-3 py-2 font-mono text-sm" />
              <button onClick={copy} className="inline-flex items-center gap-1 rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"><Copy className="h-3.5 w-3.5" /> Code</button>
              <button onClick={copyLink} className="inline-flex items-center gap-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-medium hover:bg-accent"><Link2 className="h-3.5 w-3.5" /> Link</button>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-3 text-xs">
            <div className="mb-1 inline-flex items-center gap-1.5 text-muted-foreground">
              {sending && <Loader2 className="h-3 w-3 animate-spin text-primary" />} {status || "Idle"}
            </div>
            {sending && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
                <div className="h-full bg-gradient-primary transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
            )}
          </div>

          <p className="text-[11px] text-muted-foreground">
            Bytes travel directly between browsers over WebRTC (DTLS-encrypted). The room code passes through a public signaling broker — your file does not.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <div>
      <div className="flex items-center gap-2 px-6 pt-4 text-xs">
        <button onClick={() => { peerRef.current?.destroy(); setMode(null); setReceived(null); setJoinCode(""); }}
          className="text-muted-foreground hover:text-foreground">← back</button>
      </div>
      <div className="m-6 space-y-4 rounded-2xl border border-border bg-canvas/40 p-6">
        <div>
          <label className="mb-1 block text-xs font-medium text-muted-foreground">Room code</label>
          <div className="flex gap-2">
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.trim())}
              placeholder="paperjet-XXX-XXX"
              className="flex-1 rounded-lg border border-input bg-surface px-3 py-2 font-mono text-sm"
              autoFocus
            />
            <button onClick={join} disabled={joining || !joinCode}
              className="inline-flex items-center gap-2 rounded-lg bg-gradient-primary px-4 py-2 text-sm font-semibold text-primary-foreground shadow-glow disabled:opacity-50">
              {joining ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wifi className="h-4 w-4" />} Connect
            </button>
          </div>
        </div>

        {(status || recvProgress > 0) && (
          <div className="rounded-lg border border-border bg-surface p-3 text-xs">
            <div className="text-muted-foreground">{status}</div>
            {recvProgress > 0 && (
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-border">
                <div className="h-full bg-gradient-primary transition-all" style={{ width: `${recvProgress * 100}%` }} />
              </div>
            )}
          </div>
        )}

        {received && (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs">
            ✅ Saved <strong>{received.name}</strong> ({(received.size / 1024).toFixed(0)} KB) to your downloads.
          </div>
        )}
      </div>
    </div>
  );
}