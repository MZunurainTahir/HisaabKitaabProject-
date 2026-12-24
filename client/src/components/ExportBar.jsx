import { api, getToken } from '../api.js';
import { useToast } from '../toast.jsx';

export default function ExportBar({ base }) {
  const toast = useToast();

  async function download() {
    const url = `${import.meta.env.VITE_API_URL || ''}/api${base}/export.csv`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => null);
    if (!res?.ok) return toast('Could not export the statement.', { kind: 'error' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'hisaab-statement.csv';
    link.click();
    URL.revokeObjectURL(link.href);
  }

  async function copy() {
    try {
      const { message } = await api(`${base}/settle-message`);
      await navigator.clipboard.writeText(message);
      toast('Settle-up message copied.');
    } catch {
      toast('Could not copy the message.', { kind: 'error' });
    }
  }

  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
      <button type="button" className="btn btn-sm btn-outline" onClick={download}>Download statement (CSV)</button>
      <button type="button" className="btn btn-sm btn-outline" onClick={copy}>Copy settle-up message</button>
    </div>
  );
}
