import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Database,
  Download,
  FileText,
  FileUp,
  Info,
  Loader2,
  Mail,
  Trash2,
} from 'lucide-react';
import { parseCsvImport, parseEmlOrTextImport } from '../domain/parsers';
import type { MailRecord, MailSourceType } from '../domain/types';

interface SourcesViewProps {
  activeSource: MailSourceType;
  gmailRecords: MailRecord[];
  importedRecords: MailRecord[];
  demoRecordsCount: number;
  lookbackMonths: number;
  gmailLoading: boolean;
  gmailError: string | null;
  gmailWarning: string | null;
  onSelectSource: (source: MailSourceType) => void;
  onAddImportedRecords: (records: MailRecord[]) => void;
  onRequestClearFetched: () => void;
}

const SAMPLE_PASTE_EMAIL = `Date: 2026-11-24
From: Claire Vance <claire.vance@northbridge-board.invalid>
To: alex.morgan@meridian-media.invalid
Subject: Updated Board Governance Note

I will share the updated board charter addendum by 29 November.
---
Date: 2026-11-25
From: Henrik Solberg <henrik.solberg@nordicstream.invalid>
To: alex.morgan@meridian-media.invalid, samira.haddad@meridian-media.invalid
Subject: NordicStream Minimum Guarantee & Technical Specs

NordicStream is ready for tomorrow's carriage review. I will confirm the Nordic Q1 promotional spend by 3 December. Could you send the updated launch timetable before Friday?
---
Date: 2026-11-25
From: Martin Kowalski <martin.kowalski@bjg-union.invalid>
To: alex.morgan@meridian-media.invalid, hannah.lindqvist@meridian-media.invalid
Subject: Night-Shift Allowance Counter-Proposal Attached

Attached is our night-shift allowance counter-proposal as promised ahead of tomorrow's talks.`;

const SAMPLE_CSV_CONTENT = `date,from,to,subject,body
2026-11-21,"Claire Vance <claire.vance@northbridge-board.invalid>","alex.morgan@meridian-media.invalid","Board Remuneration Agenda Prep","I will circulate the remuneration benchmarking memo by 28 November."
2026-11-23,"Fiona McAllister <fiona.mcallister@horizon-adgroup.invalid>","alex.morgan@meridian-media.invalid; samira.haddad@meridian-media.invalid","Q1 Upfront Pricing & Sponsorship","We are concerned about documentary delivery timing. I will confirm Q1 scatter floors by 1 December."
2026-11-25,"Priya Nair <priya.nair@meridian-media.invalid>","claire.vance@northbridge-board.invalid","Q4 Margin Sensitivity Update","Attached is the updated Q4 margin sensitivity bridge for tomorrow's board session."`;

function downloadSampleFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const SourcesView: React.FC<SourcesViewProps> = ({
  activeSource,
  gmailRecords,
  importedRecords,
  demoRecordsCount,
  lookbackMonths,
  gmailLoading,
  gmailError,
  gmailWarning,
  onSelectSource,
  onAddImportedRecords,
  onRequestClearFetched,
}) => {
  const [pasteText, setPasteText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const externalRecords =
    activeSource === 'gmail'
      ? gmailRecords
      : activeSource === 'import'
      ? importedRecords
      : [...gmailRecords, ...importedRecords];

  const dates = externalRecords.map((r) => r.dateIso.slice(0, 10)).sort();
  const dateRange =
    dates.length > 0 ? `${dates[0]} to ${dates[dates.length - 1]}` : 'None loaded';

  const uniquePeople = Array.from(
    new Set(
      externalRecords.flatMap((r) => [
        `${r.fromName} <${r.fromEmail}>`,
        ...r.toEmails,
      ])
    )
  ).slice(0, 20);

  const handlePasteSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    setImportSuccess(null);

    const result = parseEmlOrTextImport(pasteText, 'pasted text');
    if (result.error) {
      setImportError(result.error);
      return;
    }

    onAddImportedRecords(result.records);
    setPasteText('');
    setImportSuccess(
      `Imported ${result.records.length} record(s) labelled "added by you" and switched active source to Paste or file import.`
    );
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setImportError(null);
    setImportSuccess(null);
    const file = e.target.files?.[0];
    if (!file) return;

    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    if (!['eml', 'txt', 'csv'].includes(ext)) {
      setImportError(
        `Unsupported file "${file.name}". Please choose a .eml, .txt, or .csv file.`
      );
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    try {
      const content = await file.text();
      const result =
        ext === 'csv'
          ? parseCsvImport(content, file.name)
          : parseEmlOrTextImport(content, file.name);

      if (result.error) {
        setImportError(result.error);
        if (fileInputRef.current) fileInputRef.current.value = '';
        return;
      }

      onAddImportedRecords(result.records);
      setImportSuccess(
        `Imported ${result.records.length} record(s) from "${file.name}" labelled "added by you".`
      );
    } catch {
      setImportError(`Unable to read file "${file.name}".`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportSampleBatchNow = () => {
    setImportError(null);
    setImportSuccess(null);
    const result = parseEmlOrTextImport(SAMPLE_PASTE_EMAIL, 'sample email batch');
    if (result.error) {
      setImportError(result.error);
      return;
    }
    onAddImportedRecords(result.records);
    setImportSuccess(
      `Imported ${result.records.length} sample email(s) labelled "added by you" and switched active source to Paste or file import.`
    );
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-zinc-200 pb-5">
        <div className="text-xs text-zinc-500">
          Pluggable read-only MailSource · Sources are never mixed silently
        </div>
        <h1 className="mt-1.5 font-editorial text-3xl font-semibold text-zinc-900">
          Mail &amp; Record Sources
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Choose which single source feeds your briefs. Every source implements the same
          read-only lookup interface scoped to meeting attendees and your{' '}
          {lookbackMonths}-month look-back window.
        </p>
      </div>

      {/* Privacy Notice */}
      <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-stone-50 p-4 text-xs text-zinc-700">
        <Info className="mt-0.5 h-4 w-4 text-zinc-700 shrink-0" />
        <div>
          <span className="font-semibold text-zinc-900">Privacy note: </span>
          Real emails may contain confidential or personal information; use a work account
          only if your organisation allows it. Local copies are stored solely in this
          browser and never sent, shared, or written to a server database.
        </div>
      </div>

      {/* Source Chooser */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <button
          type="button"
          onClick={() => onSelectSource('demo')}
          className={`flex flex-col items-start gap-2 rounded-lg border p-5 text-left transition-colors ${
            activeSource === 'demo'
              ? 'border-zinc-900 bg-white ring-1 ring-zinc-900'
              : 'border-zinc-200 bg-white hover:bg-stone-50'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <Database className="h-4 w-4 text-zinc-700" />
            <span className="text-[11px] font-medium text-zinc-600">
              {activeSource === 'demo' ? 'Active Source' : 'Select'}
            </span>
          </div>
          <div className="text-sm font-semibold text-zinc-900">Demonstration data</div>
          <p className="text-xs leading-relaxed text-zinc-600">
            Seeded synthetic dataset ({demoRecordsCount} records across 20 fictional people,
            reproducible on every reload). Labelled SIMULATED - synthetic data.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectSource('gmail')}
          disabled={gmailLoading}
          className={`flex flex-col items-start gap-2 rounded-lg border p-5 text-left transition-colors ${
            activeSource === 'gmail'
              ? 'border-zinc-900 bg-white ring-1 ring-zinc-900'
              : 'border-zinc-200 bg-white hover:bg-stone-50'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            {gmailLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-zinc-700" />
            ) : (
              <Mail className="h-4 w-4 text-zinc-700" />
            )}
            <span className="text-[11px] font-medium text-zinc-600">
              {gmailLoading
                ? 'Checking...'
                : activeSource === 'gmail'
                ? 'Active Source'
                : 'Read-only fetch'}
            </span>
          </div>
          <div className="text-sm font-semibold text-zinc-900">
            Existing Gmail connection (read-only)
          </div>
          <p className="text-xs leading-relaxed text-zinc-600">
            Uses only a pre-configured server connection in this environment. Searches
            strictly for briefed attendees within {lookbackMonths} months; bodies truncated
            to 4,000 characters.
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectSource('import')}
          className={`flex flex-col items-start gap-2 rounded-lg border p-5 text-left transition-colors ${
            activeSource === 'import'
              ? 'border-zinc-900 bg-white ring-1 ring-zinc-900'
              : 'border-zinc-200 bg-white hover:bg-stone-50'
          }`}
        >
          <div className="flex w-full items-center justify-between">
            <FileUp className="h-4 w-4 text-zinc-700" />
            <span className="text-[11px] font-medium text-zinc-600">
              {activeSource === 'import' ? 'Active Source' : 'Select'}
            </span>
          </div>
          <div className="text-sm font-semibold text-zinc-900">
            Paste or file import
          </div>
          <p className="text-xs leading-relaxed text-zinc-600">
            Always available with no external connection. Paste email text or upload .eml,
            .txt, or .csv files. Records are labelled &ldquo;added by you&rdquo;.
          </p>
        </button>
      </section>

      {gmailError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 text-red-700 shrink-0" />
          <div>{gmailError}</div>
        </div>
      )}

      {gmailWarning && (
        <div
          role="status"
          className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs font-medium text-amber-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" />
          <div>{gmailWarning}</div>
        </div>
      )}

      {/* Fetched Records Panel */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-zinc-900">
              Fetched &amp; Imported Records
            </h2>
            <p className="text-xs text-zinc-500">
              Local copies stored in this browser ({activeSource === 'gmail' ? 'Gmail read-only' : activeSource === 'import' ? 'Added by you' : 'External records currently loaded alongside browser state'}).
            </p>
          </div>
          <button
            type="button"
            disabled={gmailRecords.length === 0 && importedRecords.length === 0}
            onClick={onRequestClearFetched}
            className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Remove all fetched records</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-4 border-t border-zinc-100 pt-4 sm:grid-cols-3">
          <div>
            <div className="text-xs text-zinc-500">Loaded Count</div>
            <div className="mt-1 font-mono text-2xl font-semibold text-zinc-900 tabular-nums">
              {externalRecords.length}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">Date Range</div>
            <div className="mt-1 font-mono text-sm font-medium text-zinc-900 tabular-nums">
              {dateRange}
            </div>
          </div>
          <div>
            <div className="text-xs text-zinc-500">People Referenced</div>
            <div className="mt-1 text-xs text-zinc-700">
              {uniquePeople.length > 0
                ? uniquePeople.join(', ')
                : 'No external Gmail or imported records loaded yet.'}
            </div>
          </div>
        </div>
      </section>

      {/* Paste or File Import Form */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-5">
        <div>
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Paste or File Import
          </h2>
          <p className="mt-1 text-xs text-zinc-600">
            Upload a <code className="font-mono">.eml</code>,{' '}
            <code className="font-mono">.txt</code>, or{' '}
            <code className="font-mono">.csv</code> file (CSV columns:{' '}
            <code className="font-mono">date, from, to, subject, body</code>), or paste email
            text below.
          </p>
        </div>

        {importError && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {importError}
          </div>
        )}

        {importSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{importSuccess}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50">
            <FileUp className="h-3.5 w-3.5" />
            <span>Choose .eml, .txt, or .csv File</span>
            <input
              ref={fileInputRef}
              type="file"
              accept=".eml,.txt,.csv"
              onChange={(e) => void handleFileChange(e)}
              className="sr-only"
            />
          </label>
          <button
            type="button"
            onClick={() => setPasteText(SAMPLE_PASTE_EMAIL)}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Load Sample Emails into Editor</span>
          </button>
          <button
            type="button"
            onClick={handleImportSampleBatchNow}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-900 bg-zinc-900 px-3 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            <span>Import 3 Sample Emails Now</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadSampleFile(
                'sample-executive-emails.csv',
                SAMPLE_CSV_CONTENT,
                'text/csv;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Sample .csv</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadSampleFile(
                'sample-executive-emails.eml',
                SAMPLE_PASTE_EMAIL,
                'message/rfc822;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-600 underline-offset-2 hover:text-zinc-900 hover:underline"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download Sample .eml</span>
          </button>
        </div>

        <form onSubmit={handlePasteSubmit} className="space-y-3">
          <label className="block text-xs font-medium text-zinc-700">
            Paste Email Text (separate multiple messages with <code>---</code>)
            <textarea
              rows={6}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder={SAMPLE_PASTE_EMAIL}
              className="mt-1.5 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>

          <button
            type="submit"
            className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Import Pasted Email
          </button>
        </form>
      </section>

      {/* How Promises Are Detected */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-3">
        <h2 className="font-editorial text-xl font-semibold text-zinc-900">
          How Promises Are Detected (Deterministic Rules)
        </h2>
        <div className="grid grid-cols-1 gap-4 text-xs leading-relaxed text-zinc-600 md:grid-cols-2">
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-900">Included Commitment Patterns</div>
            <p>
              Sentences containing &ldquo;I will&rdquo;, &ldquo;I&apos;ll&rdquo;, &ldquo;we
              will&rdquo;, &ldquo;we&apos;ll&rdquo;, &ldquo;I am going to&rdquo;, or a named
              person followed by &ldquo;will&rdquo; / &ldquo;to&rdquo; and an action verb
              (send, share, confirm, circulate, prepare, review, deliver).
            </p>
            <p>
              Due dates (&ldquo;by Friday&rdquo;, &ldquo;by 20 November&rdquo;, &ldquo;by end
              of month&rdquo;, &ldquo;within two weeks&rdquo;) are resolved against the
              message date.
            </p>
          </div>
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-900">Excluded &amp; Merged Logic</div>
            <p>
              Questions, requests starting with could/can/would/please, conditionals
              containing if/unless, and negations are never extracted as promises.
            </p>
            <p>
              Restated commitments from the same side are merged into one item. Later messages
              with completion phrases (&ldquo;attached&rdquo;, &ldquo;sent&rdquo;, &ldquo;as
              promised&rdquo;) sharing at least two key words close the promise (flagged late
              if after the due date).
            </p>
          </div>
        </div>
      </section>
    </div>
  );
};
