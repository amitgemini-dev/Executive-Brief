import React from 'react';
import { X } from 'lucide-react';
import type { MailRecord } from '../domain/types';
import { ContentLabel } from './ContentLabel';

interface SourceCitationModalProps {
  record: MailRecord | null;
  highlightSentence?: string;
  onClose: () => void;
}

function renderHighlightedBody(body: string, highlightSentence?: string): React.ReactNode {
  if (!highlightSentence || highlightSentence.trim().length < 5) {
    return body;
  }

  const target = highlightSentence.trim();
  const idx = body.indexOf(target);
  if (idx === -1) {
    const lowerIdx = body.toLowerCase().indexOf(target.toLowerCase());
    if (lowerIdx === -1) return body;
    return (
      <>
        {body.slice(0, lowerIdx)}
        <mark className="rounded-xs bg-amber-200 px-1 py-0.5 text-zinc-950 font-medium">
          {body.slice(lowerIdx, lowerIdx + target.length)}
        </mark>
        {body.slice(lowerIdx + target.length)}
      </>
    );
  }

  return (
    <>
      {body.slice(0, idx)}
      <mark className="rounded-xs bg-amber-200 px-1 py-0.5 text-zinc-950 font-medium">
        {body.slice(idx, idx + target.length)}
      </mark>
      {body.slice(idx + target.length)}
    </>
  );
}

export const SourceCitationModal: React.FC<SourceCitationModalProps> = ({
  record,
  highlightSentence,
  onClose,
}) => {
  if (!record) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="source-citation-title"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-lg border border-zinc-200 bg-white">
        <div className="flex items-start justify-between gap-4 border-b border-zinc-200 px-6 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-zinc-500">
              <ContentLabel kind="Fact" />
              <span>{record.originLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="capitalize">{record.kind.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{record.dateIso}</span>
            </div>
            <h3
              id="source-citation-title"
              className="mt-1.5 font-editorial text-lg font-semibold text-zinc-900"
            >
              {record.subject}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close source record"
            className="rounded-md border border-zinc-200 p-2 text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-zinc-100 bg-stone-50 px-6 py-3 text-xs text-zinc-600 space-y-1">
          <div>
            <span className="font-semibold text-zinc-800">From:</span>{' '}
            {record.fromName} &lt;{record.fromEmail}&gt;
          </div>
          <div>
            <span className="font-semibold text-zinc-800">To:</span>{' '}
            {record.toEmails.join(', ')}
          </div>
        </div>

        <div className="overflow-y-auto px-6 py-5">
          <div className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-800">
            {renderHighlightedBody(record.body, highlightSentence)}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 px-6 py-3 text-xs text-zinc-500">
          <span>Read-only local source view</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-zinc-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-zinc-800"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
