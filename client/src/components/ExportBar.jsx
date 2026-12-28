import { Download, Printer, Share2 } from 'lucide-react';
import { api, apiBaseUrl, getToken } from '../api.js';
import { useToast } from '../toast.jsx';

export default function ExportBar({ base }) {
  const toast = useToast();

  async function downloadCsv() {
    const url = `${apiBaseUrl()}/api${base}/export.csv`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => null);
    if (!res?.ok) return toast('Could not export CSV statement.', { kind: 'error' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await res.blob());
    link.download = 'hisaabkitab-statement.csv';
    link.click();
    URL.revokeObjectURL(link.href);
    toast('CSV ledger exported.');
  }

  async function copySettle() {
    try {
      const { message } = await api(`${base}/settle-message`);
      await navigator.clipboard.writeText(message);
      toast('Settle-up summary copied to clipboard.');
    } catch {
      toast('Could not copy summary.', { kind: 'error' });
    }
  }

  function printPdfReport() {
    window.print();
  }

  return (
    <div className="export-bar no-print">
      <button type="button" className="btn btn-sm btn-outline" onClick={downloadCsv}>
        <Download size={14} /> Export CSV
      </button>
      <button type="button" className="btn btn-sm btn-outline" onClick={printPdfReport}>
        <Printer size={14} /> Print / Save PDF
      </button>
      <button type="button" className="btn btn-sm btn-outline" onClick={copySettle}>
        <Share2 size={14} /> Copy settle-up summary
      </button>
    </div>
  );
}
