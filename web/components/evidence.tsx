'use client';

import { useEffect, useRef, useState } from 'react';
import { FileText, Image as ImageIcon, Loader2, Mic, Paperclip, Square, Video } from 'lucide-react';
import { api, openBlob } from '../lib/api';
import { fmtDateTime } from '../lib/format';
import { Button, Modal, errMsg, useToast } from './ui';

export const EVIDENCE_ACCEPT = 'image/*,audio/*,video/*,application/pdf,.doc,.docx,.xls,.xlsx,.csv,.txt';

export type EvidenceKind = 'KPI_SUBMISSION' | 'CHECKLIST_COMPLETION' | 'TASK';

export interface EvidenceItem {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt?: string;
}

export function fileIcon(mime: string) {
  if (mime.startsWith('image/')) return <ImageIcon size={14} />;
  if (mime.startsWith('audio/')) return <Mic size={14} />;
  if (mime.startsWith('video/')) return <Video size={14} />;
  return <FileText size={14} />;
}

export function fmtSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** Sends one file to the evidence endpoint for a KPI report, checklist record, or task. */
async function uploadEvidence(kind: EvidenceKind, refId: string, file: File) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('kind', kind);
  fd.append('refId', refId);
  await api('/evidence/upload', { form: fd });
}

/** Uploads a file or photo as evidence. */
export function AttachEvidence({
  kind,
  refId,
  onUploaded,
  label = 'Attach evidence',
  disabled,
}: {
  kind: EvidenceKind;
  refId: string;
  onUploaded: () => void;
  label?: string;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      await uploadEvidence(kind, refId, file);
      toast.success(`Uploaded ${file.name}`);
      onUploaded();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <label className="file-chip" style={disabled || busy ? { opacity: 0.6, pointerEvents: 'none' } : undefined}>
      {busy ? <Loader2 size={14} className="spin" /> : <Paperclip size={14} />}
      {busy ? 'Uploading…' : label}
      <input type="file" hidden accept={EVIDENCE_ACCEPT} onChange={onPick} disabled={busy || disabled} />
    </label>
  );
}

/** Picks the first recording format the browser supports. */
function recordingMime(): string {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  if (typeof MediaRecorder === 'undefined') return '';
  return options.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
}

/**
 * Records a voice note with the microphone and uploads it as evidence.
 * Works on localhost and HTTPS (browsers only allow microphone access there).
 */
export function VoiceRecorder({
  kind,
  refId,
  onUploaded,
  disabled,
}: {
  kind: EvidenceKind;
  refId: string;
  onUploaded: () => void;
  disabled?: boolean;
}) {
  const toast = useToast();
  const [state, setState] = useState<'idle' | 'recording' | 'saving'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const chunks = useRef<Blob[]>([]);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearInterval(timer.current);
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Voice recording is not supported in this browser. Attach an audio file instead.');
      return;
    }
    try {
      stream.current = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = recordingMime();
      const rec = mime ? new MediaRecorder(stream.current, { mimeType: mime }) : new MediaRecorder(stream.current);
      chunks.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.current.push(e.data);
      };
      rec.onstop = () => {
        stream.current?.getTracks().forEach((t) => t.stop());
        const type = (rec.mimeType || 'audio/webm').split(';')[0];
        void saveRecording(new Blob(chunks.current, { type }), type);
      };
      rec.start();
      recorder.current = rec;
      setSeconds(0);
      setState('recording');
      timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
    } catch {
      toast.error('Microphone access was blocked. Allow the microphone for this site and try again.');
    }
  }

  function stop() {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
    setState('saving');
    recorder.current?.stop();
  }

  async function saveRecording(blob: Blob, type: string) {
    if (blob.size === 0) {
      toast.error('The recording was empty. Try again.');
      setState('idle');
      return;
    }
    const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const file = new File([blob], `voice-note-${stamp}.${ext}`, { type });
    try {
      await uploadEvidence(kind, refId, file);
      toast.success('Voice note saved');
      onUploaded();
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setState('idle');
    }
  }

  if (state === 'recording') {
    return (
      <button type="button" className="file-chip" onClick={stop} aria-label="Stop recording" style={{ color: 'var(--danger)' }}>
        <Square size={12} fill="currentColor" />
        Stop · {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
      </button>
    );
  }
  return (
    <button type="button" className="file-chip" onClick={start} disabled={disabled || state === 'saving'} style={disabled || state === 'saving' ? { opacity: 0.6 } : undefined}>
      {state === 'saving' ? <Loader2 size={14} className="spin" /> : <Mic size={14} />}
      {state === 'saving' ? 'Saving voice note…' : 'Record voice note'}
    </button>
  );
}

/** Evidence files, with attach-file and voice-recording actions. */
export function EvidenceSection({
  kind,
  refId,
  items,
  onChanged,
  disabled,
}: {
  kind: EvidenceKind;
  refId: string;
  items: EvidenceItem[];
  onChanged: () => void;
  disabled?: boolean;
}) {
  return (
    <div className="stack" style={{ gap: 12 }}>
      <EvidenceList items={items} />
      <div className="row wrap" style={{ gap: 8 }}>
        <AttachEvidence kind={kind} refId={refId} onUploaded={onChanged} label="Attach file or photo" disabled={disabled} />
        <VoiceRecorder kind={kind} refId={refId} onUploaded={onChanged} disabled={disabled} />
      </div>
    </div>
  );
}

/** Dialog wrapper around EvidenceSection, used from checklist and task boards. */
export function EvidenceDialog({
  open,
  title,
  onClose,
  kind,
  refId,
  items,
  onChanged,
  disabled,
  hint,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  kind: EvidenceKind;
  refId: string | null;
  items: EvidenceItem[];
  onChanged: () => void;
  disabled?: boolean;
  hint?: string;
}) {
  return (
    <Modal
      open={open && !!refId}
      title={title}
      onClose={onClose}
      width={520}
      footer={<Button variant="secondary" onClick={onClose}>Done</Button>}
    >
      {hint && <p className="small muted" style={{ marginBottom: 12 }}>{hint}</p>}
      {refId && <EvidenceSection kind={kind} refId={refId} items={items} onChanged={onChanged} disabled={disabled} />}
    </Modal>
  );
}

/** Evidence files. Opens through an authenticated request so the file stays protected. */
export function EvidenceList({ items }: { items: EvidenceItem[] }) {
  const toast = useToast();
  if (!items || items.length === 0) return <span className="faint small">No evidence attached</span>;
  return (
    <div className="chip-row">
      {items.map((f) => (
        <button
          key={f.id}
          type="button"
          className="file-chip"
          title={`${f.fileName} · ${fmtSize(f.sizeBytes)}${f.uploadedAt ? ` · ${fmtDateTime(f.uploadedAt)}` : ''}`}
          onClick={() => openBlob(`/evidence/${f.id}/download`).catch((e) => toast.error(errMsg(e)))}
        >
          {fileIcon(f.mimeType)}
          <span className="truncate" style={{ maxWidth: 180 }}>{f.fileName}</span>
        </button>
      ))}
    </div>
  );
}
