'use client';

import { useCallback, useEffect, useState } from 'react';
import { StickyNote } from 'lucide-react';
import { api } from '@/lib/api';
import { EmptyState, Loading, errMsg } from '@/components/ui';
import { NotesSidebar } from './notes-sidebar';
import { NoteEditor } from './note-editor';

/** The working space: folders and notes on the left, a block editor on the right. */
export function NotesLayout() {
  const [folders, setFolders] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [activeFolder, setActiveFolder] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadFolders = useCallback(async () => {
    try {
      setFolders(await api('/notes/folders'));
    } catch (err) {
      setError(errMsg(err));
    }
  }, []);

  const loadNotes = useCallback(async () => {
    try {
      const params = new URLSearchParams();
      if (activeFolder) params.set('folderId', activeFolder);
      if (search.trim()) params.set('search', search.trim());
      const list = await api<any[]>(`/notes${params.toString() ? `?${params}` : ''}`);
      setNotes(list);
      if (!activeId && list.length) setActiveId(list[0].id);
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setLoading(false);
    }
  }, [activeFolder, search, activeId]);

  useEffect(() => { loadFolders(); }, [loadFolders]);
  useEffect(() => { loadNotes(); }, [loadNotes]);

  const active = notes.find((n) => n.id === activeId) ?? null;

  if (error) return <div className="small" style={{ color: 'var(--danger)' }}>{error}</div>;
  if (loading) return <Loading rows={4} />;

  return (
    <div className="row" style={{ gap: 18, alignItems: 'flex-start' }}>
      <NotesSidebar
        folders={folders}
        notes={notes}
        activeId={activeId}
        activeFolder={activeFolder}
        search={search}
        onSearch={setSearch}
        onFolder={(id) => { setActiveFolder(id); setActiveId(null); }}
        onOpen={setActiveId}
        onCreated={(note) => { setNotes((prev) => [note, ...prev]); setActiveId(note.id); }}
        onFolders={loadFolders}
      />
      {active ? (
        <NoteEditor
          key={active.id}
          note={active}
          onChanged={(saved) => setNotes((prev) => prev.map((n) => (n.id === saved.id ? { ...n, ...saved } : n)))}
          onDeleted={() => { setNotes((prev) => prev.filter((n) => n.id !== active.id)); setActiveId(null); }}
        />
      ) : (
        <div className="card" style={{ flex: 1 }}>
          <EmptyState icon={<StickyNote size={22} />} title="Your working space" body="Create a note to write, plan, and keep your own checklists." />
        </div>
      )}
    </div>
  );
}
