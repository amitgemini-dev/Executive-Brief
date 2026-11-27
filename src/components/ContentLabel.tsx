import React from 'react';

export type EpistemicKind = 'Fact' | 'Calculated' | 'AI-generated DRAFT' | 'Assumption';

interface ContentLabelProps {
  kind: EpistemicKind;
}

const STYLES: Record<EpistemicKind, string> = {
  Fact: 'bg-zinc-100 text-zinc-700 border-zinc-300',
  Calculated: 'bg-slate-100 text-slate-700 border-slate-300',
  'AI-generated DRAFT': 'bg-amber-50 text-amber-900 border-amber-300',
  Assumption: 'bg-stone-100 text-stone-700 border-stone-300',
};

export const ContentLabel: React.FC<ContentLabelProps> = ({ kind }) => {
  return (
    <span
      className={`inline-block rounded-sm border px-1.5 py-0.5 text-[11px] font-medium leading-none whitespace-nowrap shrink-0 ${STYLES[kind]}`}
    >
      {kind}
    </span>
  );
};
