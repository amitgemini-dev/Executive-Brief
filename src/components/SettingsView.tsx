import React, { useState } from 'react';
import { Plus, RotateCcw, X } from 'lucide-react';
import type { AppSettings } from '../domain/types';
import { ContentLabel } from './ContentLabel';

interface SettingsViewProps {
  settings: AppSettings;
  onUpdateSettings: (next: AppSettings) => void;
  onRequestReset: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onUpdateSettings,
  onRequestReset,
}) => {
  const [newKeyword, setNewKeyword] = useState('');

  const updateField = <K extends keyof AppSettings>(key: K, val: AppSettings[K]) => {
    onUpdateSettings({ ...settings, [key]: val });
  };

  const updateRule = <K extends keyof AppSettings['importanceRule']>(
    key: K,
    val: AppSettings['importanceRule'][K]
  ) => {
    onUpdateSettings({
      ...settings,
      importanceRule: {
        ...settings.importanceRule,
        [key]: val,
      },
    });
  };

  const handleAddKeyword = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newKeyword.trim().toLowerCase();
    if (!cleaned) return;
    if (!settings.importanceRule.keywords.includes(cleaned)) {
      updateRule('keywords', [...settings.importanceRule.keywords, cleaned]);
    }
    setNewKeyword('');
  };

  const handleRemoveKeyword = (kw: string) => {
    updateRule(
      'keywords',
      settings.importanceRule.keywords.filter((k) => k !== kw)
    );
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <ContentLabel kind="Assumption" />
            <span>Changes apply immediately across Today, Calendar, and Briefs</span>
          </div>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold text-zinc-900">
            Settings &amp; Briefing Rules
          </h1>
        </div>

        <button
          type="button"
          onClick={onRequestReset}
          className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-4 py-2 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>Reset to demonstration data</span>
        </button>
      </div>

      {/* Executive Identity */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Executive Profile
          </h2>
          <ContentLabel kind="Assumption" />
        </div>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <label className="block text-xs font-medium text-zinc-700">
            Executive Name
            <input
              type="text"
              value={settings.executiveName}
              onChange={(e) => updateField('executiveName', e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Title
            <input
              type="text"
              value={settings.executiveTitle}
              onChange={(e) => updateField('executiveTitle', e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Organisation (&ldquo;My side&rdquo;)
            <input
              type="text"
              value={settings.executiveOrganisation}
              onChange={(e) => updateField('executiveOrganisation', e.target.value)}
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
        </div>
      </section>

      {/* Importance Scoring Rule */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-5">
        <div className="flex items-center gap-2">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Importance Rule Weights
          </h2>
          <ContentLabel kind="Calculated" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <label className="block text-xs font-medium text-zinc-700">
            External attendee
            <input
              type="number"
              min={0}
              max={10}
              value={settings.importanceRule.externalAttendeeScore}
              onChange={(e) =>
                updateRule('externalAttendeeScore', Math.max(0, Number(e.target.value) || 0))
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Keyword match
            <input
              type="number"
              min={0}
              max={10}
              value={settings.importanceRule.keywordScore}
              onChange={(e) =>
                updateRule('keywordScore', Math.max(0, Number(e.target.value) || 0))
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Seniority 4 or 5
            <input
              type="number"
              min={0}
              max={10}
              value={settings.importanceRule.seniority4Or5Score}
              onChange={(e) =>
                updateRule('seniority4Or5Score', Math.max(0, Number(e.target.value) || 0))
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            8+ attendees
            <input
              type="number"
              min={0}
              max={10}
              value={settings.importanceRule.largeGroupScore}
              onChange={(e) =>
                updateRule('largeGroupScore', Math.max(0, Number(e.target.value) || 0))
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
          <label className="block text-xs font-medium text-zinc-700">
            Important at (&ge;)
            <input
              type="number"
              min={1}
              max={20}
              value={settings.importanceRule.importantThreshold}
              onChange={(e) =>
                updateRule('importantThreshold', Math.max(1, Number(e.target.value) || 1))
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <div className="text-xs font-medium text-zinc-700">
            Title &amp; Agenda Trigger Keywords
          </div>
          <div className="flex flex-wrap gap-2">
            {settings.importanceRule.keywords.map((kw) => (
              <span
                key={kw}
                className="inline-flex items-center gap-1.5 rounded-sm border border-zinc-300 bg-stone-50 px-2 py-1 text-xs font-medium text-zinc-800"
              >
                <span>{kw}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveKeyword(kw)}
                  aria-label={`Remove keyword ${kw}`}
                  className="text-zinc-500 hover:text-red-700"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>

          <form onSubmit={handleAddKeyword} className="mt-2 flex max-w-sm items-center gap-2">
            <input
              type="text"
              value={newKeyword}
              onChange={(e) => setNewKeyword(e.target.value)}
              placeholder="Add keyword (e.g. merger)"
              className="flex-1 rounded-md border border-zinc-300 px-3 py-1.5 text-xs text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-50"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>
        </div>
      </section>

      {/* Timing, Look-Back & Brief Display */}
      <section className="rounded-lg border border-zinc-200 bg-white p-6 space-y-5">
        <h2 className="font-editorial text-xl font-semibold text-zinc-900">
          Schedule, Look-back &amp; Brief Format
        </h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <label className="block text-xs font-medium text-zinc-700">
            Brief-ready lead time (minutes, 0–480)
            <input
              type="number"
              min={0}
              max={480}
              value={settings.briefLeadTimeMinutes}
              onChange={(e) =>
                updateField(
                  'briefLeadTimeMinutes',
                  Math.min(480, Math.max(0, Number(e.target.value) || 0))
                )
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] font-normal text-zinc-500">
              Default: 60 minutes before meeting start.
            </span>
          </label>

          <label className="block text-xs font-medium text-zinc-700">
            Look-back period (months, 1–12)
            <input
              type="number"
              min={1}
              max={12}
              value={settings.lookbackMonths}
              onChange={(e) =>
                updateField(
                  'lookbackMonths',
                  Math.min(12, Math.max(1, Number(e.target.value) || 6))
                )
              }
              className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
            <span className="mt-1 block text-[11px] font-normal text-zinc-500">
              Default: 6 months (maximum 12 months).
            </span>
          </label>

          <div>
            <div className="text-xs font-medium text-zinc-700">Brief length</div>
            <div className="mt-1.5 flex items-center gap-1 rounded-md border border-zinc-200 bg-stone-50 p-1">
              <button
                type="button"
                onClick={() => updateField('briefLength', 'standard')}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  settings.briefLength === 'standard'
                    ? 'bg-white text-zinc-900 border border-zinc-200'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Standard
              </button>
              <button
                type="button"
                onClick={() => updateField('briefLength', 'detailed')}
                className={`flex-1 rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  settings.briefLength === 'detailed'
                    ? 'bg-white text-zinc-900 border border-zinc-200'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                Detailed
              </button>
            </div>
            <p className="mt-1 text-[11px] text-zinc-500">
              Standard shows open, overdue, and new items. Detailed includes completed items.
            </p>
          </div>
        </div>

        {/* AI Opener Toggle */}
        <div className="flex flex-col gap-3 border-t border-zinc-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-zinc-900">
                Enable AI opener
              </span>
              <ContentLabel kind="AI-generated DRAFT" />
            </div>
            <p className="mt-0.5 text-xs text-zinc-500">
              Off by default. When enabled, calls the server to draft a 3–4 sentence opener
              from structured brief summary lines only (never raw emails).
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={settings.enableAiOpener}
            aria-label="Enable AI opener"
            onClick={() => updateField('enableAiOpener', !settings.enableAiOpener)}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-zinc-900 ${
              settings.enableAiOpener
                ? 'border-zinc-900 bg-zinc-900'
                : 'border-zinc-300 bg-zinc-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                settings.enableAiOpener ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        <div className="border-t border-zinc-100 pt-4 text-xs text-zinc-500">
          <span className="font-medium text-zinc-700">Overdue rule: </span>
          A commitment is marked OVERDUE starting the day after its due date. &ldquo;My
          side&rdquo; includes {settings.executiveName} and all internal{' '}
          {settings.executiveOrganisation} participants.
        </div>
      </section>
    </div>
  );
};
