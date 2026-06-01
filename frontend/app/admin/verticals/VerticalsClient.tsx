'use client';
import { useState } from 'react';
import { toast } from 'sonner';

interface Vertical {
  id: string;
  name: string;
  slug: string;
  is_active: boolean;
}

async function adminFetch(path: string, method: string, body?: unknown) {
  const res = await fetch('/api/admin/proxy', {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, body }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.message ?? 'Request failed');
  }
  return res.json();
}

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg shadow-xl w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-base">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">&times;</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export default function VerticalsClient({ initial }: { initial: Vertical[] }) {
  const [verticals, setVerticals] = useState<Vertical[]>(initial);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Vertical | null>(null);
  const [form, setForm] = useState({ name: '', slug: '', description: '' });
  const [saving, setSaving] = useState(false);

  function openAdd() {
    setForm({ name: '', slug: '', description: '' });
    setShowAdd(true);
  }

  function openEdit(v: Vertical) {
    setForm({ name: v.name, slug: v.slug, description: '' });
    setEditing(v);
  }

  function closeModal() { setShowAdd(false); setEditing(null); }

  async function handleSave() {
    if (!form.name.trim() || !form.slug.trim()) { toast.error('Name and slug are required'); return; }
    setSaving(true);
    try {
      if (editing) {
        const updated = await adminFetch(`/admin/verticals/${editing.id}`, 'PATCH', { name: form.name, slug: form.slug });
        setVerticals((prev) => prev.map((v) => v.id === editing.id ? { ...v, ...updated } : v));
        toast.success('Vertical updated');
      } else {
        const created = await adminFetch('/admin/verticals', 'POST', {
          name: form.name,
          slug: form.slug,
          description: form.description,
          promptTemplates: [],
          intentCategories: [],
          trustedDomains: [],
          aggregatorPlatforms: [],
          schemaTypes: [],
          communityPlatforms: [],
          reviewPlatforms: [],
        });
        setVerticals((prev) => [...prev, created]);
        toast.success('Vertical created');
      }
      closeModal();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeactivate(v: Vertical) {
    if (!confirm(`Deactivate "${v.name}"?`)) return;
    try {
      await adminFetch(`/admin/verticals/${v.id}`, 'DELETE', {});
      setVerticals((prev) => prev.map((x) => x.id === v.id ? { ...x, is_active: false } : x));
      toast.success('Vertical deactivated');
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">Verticals ({verticals.length})</h1>
        <button onClick={openAdd} className="bg-slate-900 text-white text-sm px-4 py-1.5 rounded hover:bg-slate-700">
          + Add Vertical
        </button>
      </div>

      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Name', 'Slug', 'Status', 'Actions'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {verticals.map((v) => (
            <tr key={v.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2">{v.name}</td>
              <td className="px-4 py-2 font-mono text-xs">{v.slug}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${v.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {v.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-4 py-2 flex gap-2">
                <button onClick={() => openEdit(v)} className="text-xs text-blue-600 hover:underline">Edit</button>
                {v.is_active && (
                  <button onClick={() => handleDeactivate(v)} className="text-xs text-red-500 hover:underline">Deactivate</button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(showAdd || editing) && (
        <Modal title={editing ? 'Edit Vertical' : 'Add Vertical'} onClose={closeModal}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Name</label>
              <input className="border rounded px-3 py-1.5 text-sm w-full" value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))} placeholder="e.g. Automotive" />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Slug</label>
              <input className="border rounded px-3 py-1.5 text-sm w-full font-mono" value={form.slug}
                onChange={(e) => setForm((p) => ({ ...p, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') }))}
                placeholder="e.g. automotive" disabled={!!editing} />
              {editing && <p className="text-xs text-slate-400 mt-1">Slug cannot be changed after creation.</p>}
            </div>
            {!editing && (
              <div>
                <label className="block text-xs font-medium mb-1">Description (optional)</label>
                <input className="border rounded px-3 py-1.5 text-sm w-full" value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} placeholder="Short description" />
              </div>
            )}
            <div className="flex gap-2 justify-end pt-2">
              <button onClick={closeModal} className="text-sm px-4 py-1.5 border rounded hover:bg-slate-50">Cancel</button>
              <button onClick={handleSave} disabled={saving}
                className="text-sm px-4 py-1.5 bg-slate-900 text-white rounded hover:bg-slate-700 disabled:opacity-50">
                {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
