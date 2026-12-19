import { useEffect, useRef, useState } from "react";
import { Copy, Upload, X } from "lucide-react";
import { performanceId } from "@/lib/videoSync";

export function UploadModal({ initial, accept, onClose, onLocal, onSave }: {
  initial: File | null;
  accept: string;
  onClose: () => void;
  onLocal: (file: File) => void;
  onSave: (file: File) => Promise<void>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [file, setFile] = useState(initial);
  const [link, setLink] = useState("");
  const [copy, setCopy] = useState("Copy prompt");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const invalid = !!link.trim() && !performanceId(link);
  const prompt = `$youtube-to-tab Transcribe and sync the guitar performance at ${link.trim() || "[paste YouTube or Instagram Reel URL here]"}. Verify the score and measured timing, then return one downloadable .torotab file using publish.mjs --bundle. Do not publish.`;
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);

  function select(next?: File) {
    if (!next || busy) return;
    setFile(next);
    setError("");
  }

  return (
    <dialog ref={dialog} aria-labelledby="upload-title" onCancel={e => {
      e.preventDefault();
      if (!busy) onClose();
    }} onDragOver={e => e.preventDefault()} onDrop={e => {
      e.preventDefault();
      e.stopPropagation();
      select(e.dataTransfer.files[0]);
    }} className="m-auto w-[min(92vw,480px)] rounded-2xl border border-line bg-ink-1 p-6 text-sm text-fg-1 shadow-2xl backdrop:bg-black/70">
      <header className="mb-5 flex items-center justify-between">
        <h2 id="upload-title" className="text-lg font-semibold text-fg-0">Upload tab</h2>
        <button aria-label="Close" disabled={busy} onClick={onClose}><X size={18} /></button>
      </header>
      <label className="relative flex cursor-pointer flex-col items-center gap-2 rounded-xl border border-dashed border-line-2 p-6 text-center hover:bg-white/5 focus-within:ring-2 focus-within:ring-amber">
        <Upload size={21} className="text-amber" />
        <span className="max-w-full truncate font-medium text-fg-0">{file?.name || "Choose a file or drop it here"}</span>
        <span className="text-xs">{file ? "Choose another file" : "Synced .torotab, Guitar Pro, MusicXML or text tab"}</span>
        <input type="file" disabled={busy} className="sr-only" accept={accept} onChange={e => select(e.target.files?.[0])} />
      </label>
      {error && <p role="alert" className="mt-3 text-red-400">{error}</p>}
      <div className="my-4 flex justify-end gap-4">
        {file && !/\.torotab$/i.test(file.name) && <button disabled={busy} onClick={() => onLocal(file)}>Open locally</button>}
        <button disabled={!file || busy} className="rounded-lg bg-amber px-4 py-2 font-semibold text-black disabled:opacity-40" onClick={async () => {
          if (!file) return;
          setBusy(true);
          try { await onSave(file); onClose(); }
          catch (err) {
            setError(err instanceof Error ? err.message : "Upload failed.");
            setBusy(false);
          }
        }}>{busy ? "Saving…" : "Save to library"}</button>
      </div>
      <section className="space-y-3 border-t border-line pt-5">
        <h3 className="font-semibold text-fg-0">Create a synced tab from a video</h3>
        <p className="text-xs leading-5">Paste the prompt into Codex with the youtube-to-tab skill installed. Upload the resulting .torotab file above to save the score, video link and timing together.</p>
        <input type="url" aria-label="Video URL for prompt" placeholder="YouTube or Instagram Reel URL (optional)" value={link} onChange={e => { setLink(e.target.value); setCopy("Copy prompt"); }} className="w-full rounded-lg border border-line bg-black/20 p-3" />
        {invalid && <p role="alert">Use a direct YouTube or Instagram Reel link.</p>}
        <button disabled={invalid} className="flex items-center gap-2 text-amber disabled:opacity-40" onClick={async () => {
          try { await navigator.clipboard.writeText(prompt); setCopy("Copied"); }
          catch { setCopy("Copy manually below"); }
        }}><Copy size={15} />{copy}</button>
        {copy === "Copy manually below" && <textarea readOnly className="w-full" value={prompt} onFocus={e => e.target.select()} />}
      </section>
    </dialog>
  );
}
