import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Download,
  FileText,
  Lock,
  RefreshCw,
  RotateCcw,
  Star,
} from 'lucide-react';
import {
  formatBriefAsMarkdown,
  formatBriefAsPlainText,
} from '../domain/briefEngine';
import type {
  AppSettings,
  ExtractedPromise,
  MailRecord,
  MailSourceType,
  MeetingBrief,
} from '../domain/types';
import { ContentLabel } from './ContentLabel';

interface BriefViewProps {
  brief: MeetingBrief;
  allBriefs: MeetingBrief[];
  settings: AppSettings;
  activeSource: MailSourceType;
  sourceBannerText: string;
  localDoneIds: Set<string>;
  onSelectMeeting: (meetingId: string) => void;
  onTogglePromiseDone: (promiseId: string) => void;
  onOpenCitation: (record: MailRecord, quote?: string) => void;
  onBackToToday: () => void;
  onGoToAfterMeeting: (meetingId: string) => void;
}

function downloadTextFile(filename: string, content: string, mimeType: string) {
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

export const BriefView: React.FC<BriefViewProps> = ({
  brief,
  allBriefs,
  settings,
  activeSource,
  sourceBannerText,
  localDoneIds,
  onSelectMeeting,
  onTogglePromiseDone,
  onOpenCitation,
  onBackToToday,
  onGoToAfterMeeting,
}) => {
  const [aiOpener, setAiOpener] = useState<string | null>(null);
  const [aiMode, setAiMode] = useState<'Live Gemini' | 'SIMULATED AI' | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const recordsById = new Map(brief.sourceRecords.map((r) => [r.id, r]));

  const fetchAiOpener = async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const response = await fetch('/api/ai/opener', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          meetingTitle: brief.meeting.title,
          summaryLines: brief.summaryLines,
        }),
      });
      const data = (await response.json()) as {
        opener?: string;
        mode?: 'Live Gemini' | 'SIMULATED AI';
        error?: string;
      };
      if (!response.ok || !data.opener) {
        setAiError(data.error ?? 'Unable to generate AI opener.');
      } else {
        setAiOpener(data.opener);
        setAiMode(data.mode ?? 'SIMULATED AI');
      }
    } catch {
      setAiError('Unable to reach the server to generate the AI opener.');
    } finally {
      setAiLoading(false);
    }
  };

  useEffect(() => {
    if (settings.enableAiOpener) {
      void fetchAiOpener();
    } else {
      setAiOpener(null);
      setAiMode(null);
      setAiError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brief.meeting.id, settings.enableAiOpener, brief.summaryLines.join('|')]);

  const slug = brief.meeting.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

  const renderPromiseList = (items: ExtractedPromise[], emptyMessage: string) => {
    if (items.length === 0) {
      return (
        <div className="rounded-md border border-zinc-200 bg-stone-50 px-4 py-4 text-sm text-zinc-600">
          {emptyMessage}
        </div>
      );
    }

    return (
      <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
        {items.map((item) => {
          const sourceRecord = item.sourceRecordId
            ? recordsById.get(item.sourceRecordId)
            : undefined;
          const isLocallyMarked = localDoneIds.has(item.id);

          return (
            <div key={item.id} className="p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {item.status === 'OVERDUE' && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-red-300 bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-800 whitespace-nowrap shrink-0">
                      OVERDUE {item.overdueDays} {item.overdueDays === 1 ? 'day' : 'days'}
                    </span>
                  )}
                  {item.status === 'OPEN' && (
                    <span className="inline-flex items-center rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
                      OPEN
                    </span>
                  )}
                  {item.status === 'DONE' && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800 whitespace-nowrap shrink-0">
                      <Check className="h-3 w-3" />
                      <span>DONE{item.isLate ? ' (late)' : ''}</span>
                    </span>
                  )}
                  <span className="text-xs font-semibold text-zinc-900">
                    {item.ownerName}
                  </span>
                  <span className="text-xs text-zinc-400" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-zinc-600 font-mono tabular-nums">
                    Due:{' '}
                    {item.dueDateIso ? item.dueDateIso : 'Not confirmed in your records'}
                  </span>
                  <ContentLabel kind="Fact" />
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {sourceRecord ? (
                    <button
                      type="button"
                      onClick={() => onOpenCitation(sourceRecord, item.quote)}
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                    >
                      View source
                    </button>
                  ) : (
                    <span className="rounded-sm border border-zinc-200 bg-stone-50 px-2 py-0.5 text-[11px] font-medium text-zinc-700">
                      {item.sourceCitationLabel}
                    </span>
                  )}

                  {(!item.closedByRecordId || isLocallyMarked) && (
                    <button
                      type="button"
                      onClick={() => onTogglePromiseDone(item.id)}
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 ${
                        isLocallyMarked
                          ? 'border-zinc-300 bg-zinc-100 text-zinc-700 hover:bg-zinc-200'
                          : 'border-zinc-900 bg-zinc-900 text-white hover:bg-zinc-800'
                      }`}
                    >
                      {isLocallyMarked ? (
                        <>
                          <RotateCcw className="h-3 w-3" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <Check className="h-3 w-3" />
                          <span>Mark done</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              <blockquote className="text-sm leading-relaxed text-zinc-800">
                &ldquo;{item.quote}&rdquo;
              </blockquote>

              <div className="text-xs text-zinc-500">
                Source: {item.sourceCitationLabel}
                {item.mergedSourceIds.length > 1 &&
                  ` (restated across ${item.mergedSourceIds.length} records)`}
                {item.closedDateIso && ` · Closed on ${item.closedDateIso}`}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      {/* Top Action & Meeting Switcher Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToToday}
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Today</span>
          </button>

          <select
            aria-label="Select meeting brief"
            value={brief.meeting.id}
            onChange={(e) => onSelectMeeting(e.target.value)}
            className="max-w-xs sm:max-w-md rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-900 focus:border-zinc-900 focus:outline-none"
          >
            {allBriefs.map((b) => (
              <option key={b.meeting.id} value={b.meeting.id}>
                {b.meeting.startIso.slice(0, 10)} {b.meeting.startIso.slice(11, 16)} —{' '}
                {b.meeting.title}
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${slug || 'executive-brief'}.md`,
                formatBriefAsMarkdown(brief, sourceBannerText),
                'text/markdown;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Markdown</span>
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                `${slug || 'executive-brief'}.txt`,
                formatBriefAsPlainText(brief, sourceBannerText),
                'text/plain;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Export Plain Text</span>
          </button>
          <button
            type="button"
            onClick={() => onGoToAfterMeeting(brief.meeting.id)}
            className="inline-flex items-center gap-1.5 rounded-md bg-zinc-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <span>Capture Decisions</span>
          </button>
        </div>
      </div>

      {/* Brief Header */}
      <header className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-100 pb-3 text-xs">
          <div className="flex flex-wrap items-center gap-2 text-zinc-600">
            <span className="inline-flex items-center gap-1 font-semibold text-zinc-900">
              <Lock className="h-3.5 w-3.5" />
              <span>Private to this browser</span>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {activeSource === 'demo'
                ? 'SIMULATED - synthetic data'
                : sourceBannerText}
            </span>
          </div>
          <div className="flex items-center gap-2">
            {brief.importance.isImportant ? (
              <span className="inline-flex items-center gap-1 rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900">
                <Star className="h-3 w-3 fill-amber-600 text-amber-700" />
                <span>Important · {brief.importance.score} pts</span>
              </span>
            ) : (
              <span className="rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-700">
                Standard · {brief.importance.score} pts
              </span>
            )}
            <ContentLabel kind="Calculated" />
          </div>
        </div>

        <div>
          <h1 className="font-editorial text-3xl font-semibold text-zinc-900 text-balance">
            {brief.meeting.title}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-zinc-600">
            <span className="font-mono tabular-nums text-zinc-900 font-medium">
              {brief.meeting.startIso.slice(0, 10)} · {brief.meeting.startIso.slice(11, 16)}–
              {brief.meeting.endIso.slice(11, 16)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Brief ready by {brief.readyByDisplay} (
              {brief.isReadyNow ? 'Ready now' : 'Scheduled'})
            </span>
            <span aria-hidden="true">·</span>
            <span>{brief.meeting.location}</span>
          </div>
          <p className="mt-2 text-xs text-zinc-500">
            Importance factors: {brief.importance.reasons.join(' · ')}
          </p>
        </div>

        {/* Optional AI Opener */}
        {settings.enableAiOpener && (
          <div className="rounded-md border border-zinc-200 bg-stone-50 p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-900">
                  Executive Opener
                </span>
                <ContentLabel kind="AI-generated DRAFT" />
                {aiMode && (
                  <span className="rounded-sm border border-zinc-300 bg-white px-1.5 py-0.5 text-[11px] font-mono font-medium text-zinc-700">
                    {aiMode}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void fetchAiOpener()}
                disabled={aiLoading}
                className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-900 disabled:opacity-50"
              >
                <RefreshCw className={`h-3 w-3 ${aiLoading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
            </div>

            {aiLoading ? (
              <div className="space-y-2 py-1" aria-busy="true">
                <div className="h-3 w-full rounded bg-zinc-200 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-zinc-200 animate-pulse" />
                <div className="h-3 w-4/6 rounded bg-zinc-200 animate-pulse" />
              </div>
            ) : aiError ? (
              <p className="text-xs text-red-700">{aiError}</p>
            ) : (
              <p className="text-sm leading-relaxed text-zinc-800">{aiOpener}</p>
            )}
          </div>
        )}
      </header>

      {/* Summary */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">Summary</h2>
          <ContentLabel kind="Calculated" />
        </div>
        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          <ul className="space-y-1.5 text-sm text-zinc-700">
            {brief.summaryLines.map((line, i) => (
              <li key={i} className="leading-relaxed">
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Who You Are Meeting */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Who You Are Meeting
          </h2>
          <span className="text-xs text-zinc-500 font-mono tabular-nums">
            {brief.attendees.length} participants
          </span>
        </div>

        <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-200 bg-stone-50 text-xs font-medium text-zinc-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Role &amp; Organisation</th>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Seniority</th>
                <th className="px-4 py-3">Record History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {brief.attendees.map((att) => (
                <tr key={att.email} className="hover:bg-stone-50/60">
                  <td className="px-4 py-3 font-medium text-zinc-900 whitespace-nowrap">
                    {att.name}
                    <div className="text-xs font-normal text-zinc-500">{att.email}</div>
                  </td>
                  <td className="px-4 py-3 text-zinc-700">
                    <div>{att.title}</div>
                    <div className="text-xs text-zinc-500">{att.organisation}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-zinc-600 whitespace-nowrap">
                    {att.orgType} · {att.side === 'my_side' ? 'My side' : 'External'}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-zinc-700 tabular-nums whitespace-nowrap">
                    {att.seniority} / 5
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap">
                    {att.hasHistory ? (
                      <span className="text-emerald-800 font-medium">Confirmed in records</span>
                    ) : (
                      <span className="font-medium text-amber-900">
                        Not confirmed in your records
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* What Was Discussed Last Time */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            What Was Discussed Last Time
          </h2>
          <ContentLabel kind="Fact" />
          {brief.lastMetDateIso && (
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              Last met: {brief.lastMetDateIso}
            </span>
          )}
        </div>

        {brief.discussedLastTime.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
            Not confirmed in your records.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {brief.discussedLastTime.map((item, idx) => {
              const rec = item.recordId ? recordsById.get(item.recordId) : undefined;
              return (
                <div
                  key={idx}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                >
                  <div className="space-y-1">
                    <p className="text-sm leading-relaxed text-zinc-800">{item.text}</p>
                    <div className="text-xs text-zinc-500">
                      Cited from:{' '}
                      <span className="font-medium text-zinc-700">
                        {item.citationLabel}
                      </span>{' '}
                      <span className="font-mono tabular-nums">({item.dateIso})</span>
                    </div>
                  </div>
                  {rec && (
                    <button
                      type="button"
                      onClick={() => onOpenCitation(rec, item.text)}
                      className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                    >
                      View source
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* What I Owe & What They Owe */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold text-zinc-900">What I Owe</h2>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {brief.whatIOwe.length} {brief.whatIOwe.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          {renderPromiseList(
            brief.whatIOwe,
            'No open commitments owed by your side in the current view.'
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-editorial text-xl font-semibold text-zinc-900">
              What They Owe
            </h2>
            <span className="text-xs font-mono text-zinc-500 tabular-nums">
              {brief.whatTheyOwe.length} {brief.whatTheyOwe.length === 1 ? 'item' : 'items'}
            </span>
          </div>
          {renderPromiseList(
            brief.whatTheyOwe,
            'No open commitments owed by external attendees in the current view.'
          )}
        </div>
      </section>

      {brief.hiddenCompletedCount > 0 && (
        <div className="text-xs text-zinc-500">
          Showing Standard brief length ({brief.hiddenCompletedCount} completed item
          {brief.hiddenCompletedCount === 1 ? '' : 's'} hidden; switch to Detailed in
          Settings to display completed commitments).
        </div>
      )}

      {/* New Since You Last Met */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            New Since You Last Met
          </h2>
          <ContentLabel kind="Fact" />
        </div>

        {brief.newSinceLastMet.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
            No records dated after your previous meeting with this group.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {brief.newSinceLastMet.map((item) => (
              <div
                key={item.record.id}
                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {item.flags.map((flag) => (
                      <span
                        key={flag}
                        className={`rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold whitespace-nowrap shrink-0 ${
                          flag === 'Delay' || flag === 'Important'
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-zinc-200 bg-zinc-100 text-zinc-700'
                        }`}
                      >
                        {flag}
                      </span>
                    ))}
                    <span className="font-mono text-xs text-zinc-500 tabular-nums">
                      {item.record.dateIso}
                    </span>
                    <span className="text-xs text-zinc-500">
                      {item.record.fromName}
                    </span>
                  </div>
                  <div className="text-sm font-semibold text-zinc-900">
                    {item.record.subject}
                  </div>
                  <p className="text-sm text-zinc-700 leading-relaxed">
                    &ldquo;{item.excerpt}&rdquo;
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onOpenCitation(item.record, item.excerpt)}
                  className="rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                >
                  View source
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Agenda Topics & What Records Confirm */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Agenda Topics &amp; Record Confirmation
          </h2>
          <ContentLabel kind="Fact" />
        </div>

        <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {brief.agendaCoverage.map((cov, idx) => (
            <div key={idx} className="p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-zinc-900">{cov.topic}</h3>
                {cov.confirmed ? (
                  <span className="text-xs font-medium text-emerald-800">
                    Confirmed in {cov.matches.length} record
                    {cov.matches.length === 1 ? '' : 's'}
                  </span>
                ) : (
                  <span className="rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
                    Not confirmed in your records
                  </span>
                )}
              </div>

              {cov.confirmed ? (
                <div className="space-y-2">
                  {cov.matches.map((m) => {
                    const rec = recordsById.get(m.recordId);
                    return (
                      <div
                        key={m.recordId}
                        className="flex flex-col gap-2 rounded-md bg-stone-50 p-3 sm:flex-row sm:items-start sm:justify-between"
                      >
                        <div className="text-xs text-zinc-700 space-y-0.5">
                          <div className="font-medium text-zinc-900">
                            {m.subject}{' '}
                            <span className="font-mono text-zinc-500 tabular-nums">
                              ({m.dateIso})
                            </span>
                          </div>
                          <div>&ldquo;{m.quote}&rdquo;</div>
                        </div>
                        {rec && (
                          <button
                            type="button"
                            onClick={() => onOpenCitation(rec, m.quote)}
                            className="rounded border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
                          >
                            View source
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-zinc-600">
                  No prior messages or meeting notes in the {settings.lookbackMonths}-month
                  look-back window mention this agenda topic.
                </p>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Not Confirmed In Your Records */}
      <section className="space-y-3">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Not Confirmed In Your Records
          </h2>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          {brief.notConfirmedItems.length === 0 ? (
            <p className="text-sm text-zinc-600">
              All attendees, agenda topics, and commitment due dates are confirmed in your
              active records.
            </p>
          ) : (
            <ul className="space-y-2 text-sm text-zinc-700">
              {brief.notConfirmedItems.map((item, i) => (
                <li key={i} className="flex items-start gap-2">
                  <AlertTriangle className="mt-0.5 h-4 w-4 text-amber-700 shrink-0" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* Source List */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">Source List</h2>
          <span className="text-xs font-mono text-zinc-500 tabular-nums">
            {brief.sourceRecords.length} record{brief.sourceRecords.length === 1 ? '' : 's'}
          </span>
        </div>

        {brief.sourceRecords.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
            No source records matched this meeting within the {settings.lookbackMonths}-month
            look-back window.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-zinc-200 bg-white">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-zinc-200 bg-stone-50 font-medium text-zinc-600">
                <tr>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">From</th>
                  <th className="px-4 py-2.5">Origin</th>
                  <th className="px-4 py-2.5 text-right">Inspect</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100">
                {brief.sourceRecords.map((rec) => (
                  <tr key={rec.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-2.5 font-mono text-zinc-700 tabular-nums whitespace-nowrap">
                      {rec.dateIso}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-zinc-600 whitespace-nowrap">
                      {rec.kind.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-zinc-900">{rec.subject}</td>
                    <td className="px-4 py-2.5 text-zinc-600 whitespace-nowrap">
                      {rec.fromName}
                    </td>
                    <td className="px-4 py-2.5 text-zinc-500 whitespace-nowrap">
                      {rec.originLabel}
                    </td>
                    <td className="px-4 py-2.5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenCitation(rec)}
                        className="rounded border border-zinc-300 bg-white px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-50"
                      >
                        View source
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
