'use client';
import { useState } from 'react';
import { toast } from 'sonner';

interface Prompt {
  id: string;
  text: string;
  intent_type: string;
  buyer_stage: string;
  category: string;
  priority: number;
  is_active: boolean;
}

const INTENT_TYPES = ['purchase_intent', 'comparison', 'feature_query', 'ownership', 'segment', 'local_discovery', 'trust_signal', 'price_query'];
const BUYER_STAGES = ['awareness', 'consideration', 'decision', 'retention'];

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
      <div className="bg-white rounded-lg shadow-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-base">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 text-lg leading-none">&times;</button>
        </div>
        {children}
      </div>
    </div>
  );
}

type FormState = { text: string; category: string; intentType: string; buyerStage: string; priority: string };

export default function PromptsClient({ initial }: { initial: Prompt[] }) {
  const [prompts, setPrompts] = useState<Prompt[]>(initial);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Prompt | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>({ text: '', category: '', intentType: INTENT_TYPES[0], buyerStage: BUYER_STAGES[0], priority: '5' });

  function openAdd() {
    setForm({ text: '', category: '', intentType: INTENT_TYPES[0], buyerStage: BUYER_STAGES[0], priority: '5' });
    setShowAdd(true);
  }

  function openEdit(p: Prompt) {
    setForm({ text: p.text, category: p.category, intentType: p.intent_type, buyerStage: p.buyer_stage, priority: String(p.priority) });
    setEditing(p);
  }

  function closeModal() { setShowAdd(false); setEditing(null); }

  function setField(k: keyof FormState) {
    return (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setForm((prev) => ({ ...prev, [k]: e.target.value }));
  }

  async function handleSave() {
    if (!form.text.trim() || !form.category.trim()) { toast.error('Text and category are required'); return; }
    setSaving(true);
    try {
      const payload = {
        text: form.text,
        category: form.category,
        intentType: form.intentType,
        buyerStage: form.buyerStage,
        priority: parseInt(form.priority, 10) || 5,
      };
      if (editing) {
        const updated = await adminFetch(`/admin/prompts/${editing.id}`, 'PATCH', payload);
        setPrompts((prev) => prev.map((p) => p.id === editing.id ? { ...p, ...updated } : p));
        toast.success('Prompt updated');
      } else {
        const created = await adminFetch('/admin/prompts', 'POST', payload);
        setPrompts((prev) => [...prev, created]);
        toast.success('Prompt created');
      }
      closeModal();
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    } finally {
      setSaving(false);
    }
  }

  async function handleToggle(p: Prompt) {
    const action = p.is_active ? 'deactivate' : 'activate';
    if (!confirm(`${action.charAt(0).toUpperCase() + action.slice(1)} this prompt?`)) return;
    try {
      await adminFetch(`/admin/prompts/${p.id}`, 'PATCH', { isActive: !p.is_active });
      setPrompts((prev) => prev.map((x) => x.id === p.id ? { ...x, is_active: !p.is_active } : x));
      toast.success(`Prompt ${action}d`);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : 'Failed');
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-xl font-semibold">Platform Prompts ({prompts.length})</h1>
        <button onClick={openAdd} className="bg-slate-900 text-white text-sm px-4 py-1.5 rounded hover:bg-slate-700">
          + Add Prompt
        </button>
      </div>

      <table className="w-full text-sm bg-white rounded shadow border-collapse">
        <thead className="bg-slate-100">
          <tr>
            {['Text', 'Intent', 'Stage', 'Priority', 'Status', 'Actions'].map((h) => (
              <th key={h} className="text-left px-4 py-2 font-medium">{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {prompts.map((p) => (
            <tr key={p.id} className="border-t hover:bg-slate-50">
              <td className="px-4 py-2 max-w-sm truncate" title={p.text}>{p.text}</td>
              <td className="px-4 py-2 capitalize text-xs">{p.intent_type.replace(/_/g, ' ')}</td>
              <td className="px-4 py-2 capitalize text-xs">{p.buyer_stage}</td>
              <td className="px-4 py-2">{p.priority}</td>
              <td className="px-4 py-2">
                <span className={`text-xs px-2 py-0.5 rounded-full ${p.is_active ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-500'}`}>
                  {p.is_active ? 'Active' : 'Inactive'}
                </span>
              </td>
              <td className="px-4 py-2 flex gap-2">
                <button onClick={() => openEdit(p)} className="text-xs text-blue-600 hover:underline">Edit</button>
                <button onClick={() => handleToggle(p)} className={`text-xs hover:underline ${p.is_active ? 'text-red-500' : 'text-green-600'}`}>
                  {p.is_active ? 'Deactivate' : 'Activate'}
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      {(showAdd || editing) && (
        <Modal title={editing ? 'Edit Prompt' : 'Add Prompt'} onClose={closeModal}>
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-medium mb-1">Prompt Text</label>
              <textarea rows={4} className="border rounded px-3 py-1.5 text-sm w-full resize-none" value={form.text}
                onChange={setField('text')} placeholder="Enter the prompt question..." />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Category</label>
              <input className="border rounded px-3 py-1.5 text-sm w-full" value={form.category}
                onChange={setField('category')} placeholder="e.g. brand_awareness" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium mb-1">Intent Type</label>
                <select className="border rounded px-3 py-1.5 text-sm w-full" value={form.intentType} onChange={setField('intentType')}>
                  {INTENT_TYPES.map((t) => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Buyer Stage</label>
                <select className="border rounded px-3 py-1.5 text-sm w-full" value={form.buyerStage} onChange={setField('buyerStage')}>
                  {BUYER_STAGES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Priority (0–10)</label>
              <input type="number" min={0} max={10} className="border rounded px-3 py-1.5 text-sm w-32" value={form.priority}
                onChange={setField('priority')} />
            </div>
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
