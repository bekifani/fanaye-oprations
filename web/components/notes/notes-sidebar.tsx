'use client';

import { useState } from 'react';
import { FileText, Folder as FolderIcon, FolderPlus, Pin, Plus, Search } from 'lucide-react';
import { api } from '@/lib/api';
import { Button, errMsg, useToast } from '@/components/ui';

/** Folders, search and the note list for the working space. */
export function NotesSidebar({
  folders,
  notes,
  activeId,
  activeFolder,
  search,
  onSearch,
  onFolder,
  onOpen,
  onCreated,
  onFolders,
}: {
  folders: any[];
  notes: any[];
  activeId: string | null;
  activeFolder: string | null;
  search: string;
  onSearch: (s: string) => void;
  onFolder: (id: string | null) => void;
  onOpen: (id: string) => void;
  onCreated: (note: any) => void;
  onFolders: () => void;
}) {
  const toast = useToast();
  const [folderName, setFolderName] = useState('');
  const [adding, setAdding] = useState(false);

  async function createNote() {
    try {
      const note = await api('/notes', { method: 'POST', body: { folderId: activeFolder ?? undefined } });
      onCreated(note);
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  async function createFolder() {
    if (!folderName.trim()) return;
    try {
      await api('/notes/folders', { method: 'POST', body: { name: folderName.trim() } });
      setFolderName('');
      setAdding(false);
      onFolders();
    } catch (err) {
      toast.error(errMsg(err));
    }
  }

  return (
    <aside className="stack" style={{ width: 250, flexShrink: 0, gap: 12 }}>
      <div className="row" style={{ gap: 6 }}>
        <Button size="sm" icon={<Plus size={15} />} onClick={createNote} style={{ flex: 1 }}>New note</Button>
        <Button size="sm" variant="secondary" icon={<FolderPlus size={15} />} onClick={() => setAdding((v) => !v)} aria-label="New folder" />
      </div>
      {adding && (
        <div className="row" style={{ gap: 6 }}>
          <input
            className="input"
            placeholder="Folder name"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && createFolder()}
            autoFocus
          />
        </div>
      )}
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', opacity: 0.5 }} />
        <input
          className="input"
          style={{ paddingLeft: 32 }}
          placeholder="Search notes"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
        />
      </div>
      <div className="stack" style={{ gap: 2 }}>
        <button type="button" className="row between small" onClick={() => onFolder(null)} style={{ background: activeFolder === null ? 'var(--sage)' : 'transparent', border: 'none', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', width: '100%' }}>
          <span className="row" style={{ gap: 6 }}><FileText size={14} /> All notes</span>
        </button>
        {folders.map((f) => (
          <button key={f.id} type="button" className="row between small" onClick={() => onFolder(f.id)} style={{ background: activeFolder === f.id ? 'var(--sage)' : 'transparent', border: 'none', borderRadius: 8, padding: '7px 10px', cursor: 'pointer', width: '100%' }}>
            <span className="row" style={{ gap: 6 }}><FolderIcon size={14} /> {f.name}</span>
            <span className="faint caption">{f._count?.notes ?? 0}</span>
          </button>
        ))}
      </div>
      <div className="stack" style={{ gap: 4, overflowY: 'auto' }}>
        {notes.map((n) => (
          <button
            key={n.id}
            type="button"
            onClick={() => onOpen(n.id)}
            className="stack"
            style={{ gap: 2, textAlign: 'left', background: activeId === n.id ? 'var(--sage)' : 'transparent', border: '1px solid ' + (activeId === n.id ? 'var(--border)' : 'transparent'), borderRadius: 10, padding: '8px 10px', cursor: 'pointer', width: '100%' }}
          >
            <span className="row between" style={{ gap: 6 }}>
              <span style={{ fontWeight: 550, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{n.title || 'Untitled note'}</span>
              {n.pinned && <Pin size={12} style={{ flexShrink: 0 }} />}
            </span>
            <span className="caption faint" style={{ fontSize: 11 }}>
              {n.owner?.fullName ? `${n.owner.fullName} · ` : ''}
              {new Date(n.updatedAt).toLocaleDateString()}
            </span>
          </button>
        ))}
        {notes.length === 0 && <span className="small faint" style={{ padding: 8 }}>No notes yet.</span>}
      </div>
    </aside>
  );
}
