import { Download, FileCode, FileDown, FileJson, FileText, Loader2, Send, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { i18n } from '#imports';
import { pushGuideToCockpit } from '@/core/export/cockpit-push';
import { exportGuideAsHTML } from '@/core/export/html-export';
import { exportGuideAsMarkdown } from '@/core/export/markdown-export';
import { exportGuideAsPDF } from '@/core/export/pdf-export';
import { exportGuideAsRecordingJson } from '@/core/export/recording-json';
import type { Guide, Screenshot, Step } from '@/core/guides/types';
import { localStorage } from '@/lib/browser-api';
import { Button } from '@/ui/components/ui/button';
import { Input } from '@/ui/components/ui/input';

interface ExportMenuProps {
  guideId: string;
  guide: Guide;
  steps: Step[];
  screenshots: Map<string, Screenshot>;
}

function downloadFile(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

type CockpitStatus = { kind: 'idle' | 'sending' | 'ok' | 'error'; message?: string };

export default function ExportMenu({ guide, steps, screenshots }: ExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [cockpitOpen, setCockpitOpen] = useState(false);
  const [scriptNumber, setScriptNumber] = useState('');
  const [status, setStatus] = useState<CockpitStatus>({ kind: 'idle' });
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    if (open) document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  async function handleExport(type: 'html' | 'markdown' | 'pdf' | 'json') {
    setOpen(false);
    setExporting(true);
    try {
      if (type === 'html') {
        const html = await exportGuideAsHTML(guide, steps, screenshots);
        downloadFile(html, `${guide.title}.html`, 'text/html');
      } else if (type === 'markdown') {
        const md = await exportGuideAsMarkdown(guide, steps, screenshots);
        downloadFile(md, `${guide.title}.md`, 'text/markdown');
      } else if (type === 'json') {
        // Zeuge-JSON für den Automations-Übersetzer (Spike asa-onboarding-portal#33) — ohne Screenshots.
        const json = exportGuideAsRecordingJson(guide, steps);
        downloadFile(json, `${guide.title}.recording.json`, 'application/json');
      } else {
        const blob = await exportGuideAsPDF(guide, steps, screenshots);
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${guide.title}.pdf`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setExporting(false);
    }
  }

  function openCockpit() {
    setOpen(false);
    setStatus({ kind: 'idle' });
    setCockpitOpen(true);
  }

  async function handleCockpitSend() {
    const num = scriptNumber.trim();
    if (!num) {
      setStatus({ kind: 'error', message: i18n.t('cockpit.needScriptNumber') });
      return;
    }
    const cfg = await localStorage.get(['cockpitUrl', 'cockpitToken']);
    const url = (cfg.cockpitUrl as string) || '';
    const token = (cfg.cockpitToken as string) || '';
    if (!url || !token) {
      setStatus({ kind: 'error', message: i18n.t('cockpit.notConfigured') });
      return;
    }
    setStatus({ kind: 'sending' });
    try {
      const res = await pushGuideToCockpit(guide, steps, screenshots, { url, token, scriptNumber: num });
      if (res.ok) {
        // mimik-inbox liefert `buffered`; alter mimik-import-Pfad `imported`. Fallback: gesendete Anzahl.
        const buffered =
          (res.body as { buffered?: number; imported?: number })?.buffered ??
          (res.body as { imported?: number })?.imported ??
          res.sent;
        setStatus({ kind: 'ok', message: i18n.t('cockpit.success', [String(buffered), num]) });
      } else {
        const errMsg = (res.body as { error?: string })?.error ?? '';
        setStatus({ kind: 'error', message: i18n.t('cockpit.error', [String(res.status), errMsg]) });
      }
    } catch (err) {
      setStatus({ kind: 'error', message: i18n.t('cockpit.error', ['0', String(err)]) });
    }
  }

  const items = [
    { type: 'html' as const, icon: FileCode, label: i18n.t('exportMenu.html'), onClick: () => handleExport('html') },
    {
      type: 'markdown' as const,
      icon: FileText,
      label: i18n.t('exportMenu.markdown'),
      onClick: () => handleExport('markdown'),
    },
    { type: 'pdf' as const, icon: FileDown, label: i18n.t('exportMenu.pdf'), onClick: () => handleExport('pdf') },
    { type: 'json' as const, icon: FileJson, label: i18n.t('exportMenu.json'), onClick: () => handleExport('json') },
    { type: 'cockpit' as const, icon: Send, label: i18n.t('exportMenu.cockpit'), onClick: openCockpit },
  ];

  return (
    <div ref={menuRef} className="relative">
      <Button size="sm" onClick={() => setOpen((prev) => !prev)} disabled={exporting}>
        {exporting ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />}
        {i18n.t('common.export')}
      </Button>

      {open && !exporting && (
        <div className="absolute right-0 mt-1 w-44 bg-card border border-border rounded-lg shadow-lg py-1 z-10">
          {items.map((item) => (
            <button
              key={item.type}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-foreground hover:bg-secondary"
              onClick={item.onClick}
            >
              <item.icon size={14} />
              {item.label}
            </button>
          ))}
        </div>
      )}

      {cockpitOpen && (
        <div className="absolute right-0 mt-1 w-64 bg-card border border-border rounded-lg shadow-lg p-3 z-20 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground">{i18n.t('cockpit.title')}</span>
            <button
              onClick={() => setCockpitOpen(false)}
              className="w-6 h-6 rounded-md flex items-center justify-center hover:bg-secondary"
            >
              <X size={13} />
            </button>
          </div>
          <label className="block text-[11px] font-semibold text-foreground">
            {i18n.t('cockpit.scriptNumberLabel')}
          </label>
          <Input
            value={scriptNumber}
            onChange={(e) => setScriptNumber(e.target.value)}
            placeholder={i18n.t('cockpit.scriptNumberPlaceholder')}
            disabled={status.kind === 'sending'}
          />
          <Button size="sm" className="w-full" onClick={handleCockpitSend} disabled={status.kind === 'sending'}>
            {status.kind === 'sending' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
            {status.kind === 'sending' ? i18n.t('cockpit.sending') : i18n.t('cockpit.send')}
          </Button>
          {status.message && (
            <p
              className={`text-[11px] leading-relaxed ${
                status.kind === 'ok' ? 'text-[color:var(--color-success)]' : 'text-destructive'
              }`}
            >
              {status.message}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
