'use client';

import { useEffect, useRef, useState } from 'react';
import { useCreateBlockNote } from '@blocknote/react';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/core/fonts/inter.css';
import '@blocknote/mantine/style.css';
import { api } from '@/lib/api';
import { Button, Field, errMsg, useToast } from '@/components/ui';
import { Pin, PinOff, Share2, Trash2 } from 'lucide-react';

/** Reads a note's stored content back into a BlockNote document. */
export function NoteEditor({
  note,
  onChanged,
  onDeleted,
}: {
  note: any;
  onChanged: (patch: any) => void;
  onDeleted: () => void;
}) {
  const toast = useToast();
  const editor = useCreateBlockNote();
  const [title, setTitle] = useState(note.title ?? '');
  const [loaded, setLoaded] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const latest = useRef<{ title: string; content: any }>({ title: note.title ?? '', content: note.content });

  // Load the note into the editor whenever a different note is opened.
  useEffect(() => {
    let cancelled = false;
    setLoaded(false);
    setTitle(note.title ?? '');
    latest.current = { title: note.title ?? '', content: note.content };
    (async () => {
      const blocks = Array.isArray(note.content) && note.content.length
        ? note.content
        : [{ type: 'paragraph', content: '' }];
      try {
        await editor.replaceBlocks(editor.document, blocks);
      } catch {
        // Stored content was not a valid document: start clean rather than crash.
      }
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
      if (saveTimer.current) clearTimeout(saveTimer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [note.id]);

  function scheduleSave() {
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      try {
        const saved = await api(`/notes/${note.id}`, { method: 'PATCH', body: latest.current });
        onChanged(saved);
      } catch (err) {
        toast.error(errMsg(err));
      }
    }, 800);
  }

  async function toggle(field: 'pinned' | 'shared') {
    try {
      const saved = await api(`/notes/${note.id}`, { method: 'PATCH', body: { [field]: !note[field] } });
      onChanged(saved);
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function remove() {
    try {
      await api(`/notes/${note.id}`, { method: 'DELETE' });
      toast.success('Note deleted');
      onDeleted();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  return (
    <div className="stack" style={{ gap: 14, flex: 1, minWidth: 0 }}>
      <div className="row between" style={{ gap: 12 }}>
        <input
          className="input"
          value={title}
          placeholder="Untitled note"
          onChange={(e) => {
            setTitle(e.target.value);
            latest.current = { ...latest.current, title: e.target.value };
            scheduleSave();
          }}
          style={{ fontSize: 20, fontWeight: 650, border: 'none', background: 'transparent', padding: '6px 0', flex: 1 }}
        />
        <div className="row" style={{ gap: 6 }}>
          <Button variant="ghost" size="sm" onClick={() => toggle('pinned')} icon={note.pinned ? <PinOff size={15} /> : <Pin size={15} />}>
            {note.pinned ? 'Unpin' : 'Pin'}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => toggle('shared')} icon={<Share2 size={15} />}>
            {note.shared ? 'Shared' : 'Share'}
          </Button>
          <Button variant="ghost" size="sm" onClick={remove} icon={<Trash2 size={15} />}>Delete</Button>
        </div>
      </div>
      <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: '12px 16px', background: '#fff', flex: 1, overflow: 'auto' }}>
        {loaded ? (
          <BlockNoteView
            editor={editor}
            theme="light"
            onChange={() => {
              latest.current = { ...latest.current, content: editor.document };
              scheduleSave();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
