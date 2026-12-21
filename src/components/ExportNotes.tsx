import { useStore } from '@nanostores/react';
import { useState } from 'react';
import type { ExportTarget } from '../lib/export';
import { $auth, $notes, $session, loadNote, signIn } from '../lib/store';

type Scope = 'session' | 'all';

const fmtDate = (t: number) => new Date(t).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Reads notes a few at a time so a big export doesn't trip Drive's rate limits. */
async function readAll(keys: string[], onProgress: (n: number) => void) {
  const out: Record<string, string> = {};
  let next = 0;
  let done = 0;
  const worker = async () => {
    while (next < keys.length) {
      const key = keys[next++];
      out[key] = await loadNote(key);
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: Math.min(6, keys.length) }, worker));
  return out;
}

function render(title: string, scopeLine: string, keys: string[], targets: Record<string, ExportTarget>, texts: Record<string, string>) {
  const origin = location.origin;
  const lines = [`# ${title}`, '', `_${scopeLine} · exported ${new Date().toLocaleString()} · ${keys.length} note${keys.length === 1 ? '' : 's'}_`, ''];
  for (const key of keys) {
    const t = targets[key];
    const text = texts[key]?.trim();
    if (!text) continue;
    lines.push('---', '');
    if (t.kind === 'topic') {
      lines.push(`## Topic: ${t.title}`, '', `- **Sheet:** ${t.where}`, `- **Page:** ${origin}${t.href}`);
    } else {
      lines.push(`## ${t.title}`, '');
      lines.push(`- **Where:** ${t.where}`);
      if (t.difficulty) lines.push(`- **Difficulty:** ${t.difficulty}`);
      if (t.topics?.length) lines.push(`- **Topics:** ${t.topics.join(', ')}`);
      if (t.patterns?.length) lines.push(`- **Patterns:** ${t.patterns.join(', ')}`);
      for (const [name, href] of Object.entries(t.links ?? {}))
        if (href) lines.push(`- **${name[0].toUpperCase()}${name.slice(1)}:** ${href}`);
      lines.push(`- **Tracker:** ${origin}${t.href}`);
      if (t.summary) lines.push('', `> ${t.summary.replace(/\n/g, '\n> ')}`);
    }
    lines.push('', '### My notes', '', text, '');
  }
  return lines.join('\n');
}

export default function ExportNotes({ keys: order, source, title }: { keys: string[]; source: string; title: string }) {
  const auth = useStore($auth);
  const notes = useStore($notes);
  const session = useStore($session);
  const [scope, setScope] = useState<Scope>('session');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  if (auth.status !== 'signed-in')
    return (
      <div className="export-notes muted">
        <button className="btn" onClick={signIn}>
          Sign in to export notes
        </button>
      </div>
    );

  const since = session?.startedAt ?? 0;
  const keys = order.filter((k) => {
    const f = notes[k];
    if (!f) return false;
    return scope === 'all' || !f.modifiedTime || Date.parse(f.modifiedTime) >= since;
  });

  const download = async () => {
    setError('');
    setBusy(`Reading 0/${keys.length}…`);
    try {
      const res = await fetch(source);
      if (!res.ok) throw new Error(`${res.status} loading problem details`);
      const targets: Record<string, ExportTarget> = await res.json();
      const texts = await readAll(keys, (n) => setBusy(`Reading ${n}/${keys.length}…`));
      const scopeLine = scope === 'session' ? `Session “${session?.name}” (notes edited since ${fmtDate(since)})` : 'All notes';
      const md = render(title, scopeLine, keys, targets, texts);
      const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${slug(title)}-${scope === 'session' ? slug(session?.name ?? 'session') : 'all'}-notes.md`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="export-notes">
      <select value={scope} onChange={(e) => setScope(e.target.value as Scope)} aria-label="Which notes to export">
        <option value="session">This session ({session?.name})</option>
        <option value="all">All notes</option>
      </select>
      <button className="btn" disabled={!keys.length || !!busy} onClick={download}>
        {busy || `Download ${keys.length} note${keys.length === 1 ? '' : 's'} (.md)`}
      </button>
      {error && <span className="error">Could not export: {error}</span>}
      <style>{`
        .export-notes { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 12px 0; font-size: 14px; }
        .export-notes select { font: inherit; padding: 6px 8px; border-radius: 8px; border: 1px solid var(--border); background: var(--surface); color: var(--text); }
        .export-notes .btn:disabled { opacity: .55; cursor: default; }
        .export-notes .error { color: #e5484d; font-size: 13px; }
      `}</style>
    </div>
  );
}
