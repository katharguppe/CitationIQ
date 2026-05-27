'use client';

import { Download } from 'lucide-react';

export default function DownloadReportButton() {
  return (
    <button
      onClick={() => window.print()}
      className="flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium border border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50 transition-colors"
    >
      <Download size={14} />
      Download PDF
    </button>
  );
}
