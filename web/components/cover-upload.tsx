'use client';

import { useRef, useState } from 'react';
import { Image as ImageIcon, Loader2, Upload, X } from 'lucide-react';
import { api } from '@/lib/api';
import { errMsg, useToast } from '@/components/ui';

const COVER_PRESETS = ['#1f4d3a', '#3d6b54', '#0f766e', '#1e3a5f', '#c4a35a', '#d97745', '#b91c1c', '#57534e'];

/** Color swatches + image file upload (Cloudinary). No URL field. */
export function CoverPicker({
  coverColor,
  coverUrl,
  onColor,
  onUrl,
  onClear,
}: {
  coverColor: string;
  coverUrl: string;
  onColor: (color: string) => void;
  onUrl: (url: string) => void;
  onClear: () => void;
}) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Image must be 8 MB or smaller');
      return;
    }
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api<{ url: string }>('/files/upload', { form: fd });
      onUrl(res.url);
      toast.success('Cover uploaded');
    } catch (err) {
      toast.error(errMsg(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack" style={{ gap: 10 }}>
      {(coverUrl || coverColor) && (
        <div
          aria-hidden
          style={{
            height: 88,
            borderRadius: 10,
            border: '1px solid var(--border)',
            backgroundColor: coverColor || 'var(--sunken)',
            backgroundImage: coverUrl ? `url("${String(coverUrl).replace(/"/g, '%22')}")` : undefined,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            position: 'relative',
          }}
        >
          <button
            type="button"
            aria-label="Remove cover"
            onClick={onClear}
            style={{
              position: 'absolute',
              top: 8,
              right: 8,
              width: 28,
              height: 28,
              borderRadius: 8,
              border: 0,
              background: 'rgba(0,0,0,0.55)',
              color: '#fff',
              display: 'inline-grid',
              placeItems: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <div className="row wrap" style={{ gap: 8 }}>
        <button
          type="button"
          aria-label="No cover color"
          onClick={() => onColor('')}
          style={{
            width: 28,
            height: 28,
            borderRadius: 8,
            border: coverColor ? '1px solid var(--border)' : '2px solid var(--forest)',
            background: '#fff',
            cursor: 'pointer',
          }}
        />
        {COVER_PRESETS.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`Cover ${c}`}
            onClick={() => onColor(c)}
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              border: coverColor === c ? '2px solid var(--ink)' : '1px solid transparent',
              background: c,
              cursor: 'pointer',
              boxShadow: coverColor === c ? '0 0 0 2px #fff inset' : undefined,
            }}
          />
        ))}
      </div>

      <div className="row wrap" style={{ gap: 8 }}>
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="row"
          style={{
            gap: 8,
            padding: '8px 12px',
            borderRadius: 10,
            border: '1px dashed var(--border-strong)',
            background: '#fff',
            color: 'var(--ink)',
            fontSize: 13,
            fontWeight: 600,
            cursor: busy ? 'wait' : 'pointer',
            opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? <Loader2 size={15} className="spin" /> : coverUrl ? <ImageIcon size={15} /> : <Upload size={15} />}
          {busy ? 'Uploading…' : coverUrl ? 'Replace image' : 'Upload cover image'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/gif"
          hidden
          onChange={onPick}
        />
      </div>
      <span className="small faint">JPEG, PNG, WebP or GIF · up to 8 MB</span>
    </div>
  );
}
