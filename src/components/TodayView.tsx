import React from 'react';
import { ArrowRight, CheckCircle2, Clock, Star } from 'lucide-react';
import type { AppSettings, MeetingBrief, MailSourceType } from '../domain/types';
import { ContentLabel } from './ContentLabel';

interface TodayViewProps {
  todayBriefs: MeetingBrief[];
  settings: AppSettings;
  activeSource: MailSourceType;
  referenceNowIso: string;
  onOpenBrief: (meetingId: string) => void;
}

export const TodayView: React.FC<TodayViewProps> = ({
  todayBriefs,
  settings,
  activeSource,
  referenceNowIso,
  onOpenBrief,
}) => {
  const importantCount = todayBriefs.filter((b) => b.importance.isImportant).length;
  const readyNowCount = todayBriefs.filter((b) => b.isReadyNow).length;

  // Deduplicate overdue promises across today's briefs by promise ID
  const overdueUnique = new Map<string, number>();
  for (const b of todayBriefs) {
    for (const p of [...b.whatIOwe, ...b.whatTheyOwe]) {
      if (p.status === 'OVERDUE') {
        overdueUnique.set(p.id, p.overdueDays);
      }
    }
  }
  const overdueTotal = overdueUnique.size;

  const refDateDisplay = referenceNowIso.slice(0, 10);
  const refTimeDisplay = referenceNowIso.slice(11, 16);

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between border-b border-zinc-200 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-zinc-500">
            <span>{settings.executiveName}</span>
            <span aria-hidden="true">·</span>
            <span>{settings.executiveTitle}</span>
            <span aria-hidden="true">·</span>
            <span>{settings.executiveOrganisation}</span>
            {activeSource === 'demo' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-800">SIMULATED - synthetic data</span>
              </>
            )}
          </div>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold tracking-tight text-zinc-900 text-balance">
            Thursday, 26 November 2026
          </h1>
        </div>
        <div className="text-xs text-zinc-500 font-mono tabular-nums">
          Reference clock: {refDateDisplay} {refTimeDisplay} · Lead time:{' '}
          {settings.briefLeadTimeMinutes} min
        </div>
      </div>

      {/* Four KPI tiles */}
      <section aria-label="Today summary metrics" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="text-xs font-medium text-zinc-500">Meetings Today</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-zinc-900 tabular-nums">
            {todayBriefs.length}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">Chronological schedule</div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="text-xs font-medium text-zinc-500">Important Meetings</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-zinc-900 tabular-nums">
            {importantCount}
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs text-zinc-500">
            <ContentLabel kind="Calculated" />
            <span>Score &ge; {settings.importanceRule.importantThreshold}</span>
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="text-xs font-medium text-zinc-500">Briefs Ready Now</div>
          <div className="mt-2 font-mono text-3xl font-semibold text-emerald-800 tabular-nums">
            {readyNowCount}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">
            Of {todayBriefs.length} total today
          </div>
        </div>

        <div className="rounded-lg border border-zinc-200 bg-white p-5">
          <div className="text-xs font-medium text-zinc-500">Overdue Items</div>
          <div
            className={`mt-2 font-mono text-3xl font-semibold tabular-nums ${
              overdueTotal > 0 ? 'text-red-700' : 'text-zinc-900'
            }`}
          >
            {overdueTotal}
          </div>
          <div className="mt-1.5 text-xs text-zinc-500">
            Past due date across today&apos;s groups
          </div>
        </div>
      </section>

      {/* Today's meetings in time order */}
      <section aria-label="Today's meetings">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-editorial text-xl font-semibold text-zinc-900">
            Today&apos;s Briefings
          </h2>
          <span className="text-xs text-zinc-500">
            Click any meeting to inspect commitments, facts, and unconfirmed items
          </span>
        </div>

        {todayBriefs.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-8 text-center text-sm text-zinc-600">
            No meetings are scheduled for 26 November 2026. Add one on the Calendar screen.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {todayBriefs.map((brief) => {
              const startTime = brief.meeting.startIso.slice(11, 16);
              const endTime = brief.meeting.endIso.slice(11, 16);
              const overdueCount = [...brief.whatIOwe, ...brief.whatTheyOwe].filter(
                (p) => p.status === 'OVERDUE'
              ).length;
              const openCount = [...brief.whatIOwe, ...brief.whatTheyOwe].filter(
                (p) => p.status === 'OPEN'
              ).length;

              return (
                <div
                  key={brief.meeting.id}
                  className="flex flex-col gap-4 p-5 transition-colors hover:bg-stone-50/70 lg:flex-row lg:items-center lg:justify-between"
                >
                  <div className="flex flex-col gap-2 lg:flex-row lg:items-start lg:gap-6 min-w-0">
                    {/* Time + Ready status */}
                    <div className="w-40 shrink-0">
                      <div className="font-mono text-sm font-semibold text-zinc-900 tabular-nums">
                        {startTime} – {endTime}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs">
                        {brief.isReadyNow ? (
                          <span className="inline-flex items-center gap-1 font-medium text-emerald-800">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Ready now</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-zinc-600">
                            <Clock className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-mono tabular-nums">
                              Ready by {brief.readyByDisplay}
                            </span>
                          </span>
                        )}
                      </div>
                      {brief.isReadyNow && (
                        <div className="mt-0.5 text-[11px] font-mono text-zinc-500 tabular-nums">
                          Brief ready at {brief.readyByDisplay}
                        </div>
                      )}
                    </div>

                    {/* Title, metadata & importance reasons */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {brief.importance.isImportant ? (
                          <span className="inline-flex items-center gap-1 rounded-sm border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 whitespace-nowrap shrink-0">
                            <Star className="h-3 w-3 fill-amber-600 text-amber-700" />
                            <span>Important · {brief.importance.score} pts</span>
                          </span>
                        ) : (
                          <span className="inline-block rounded-sm border border-zinc-200 bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600 whitespace-nowrap shrink-0">
                            Internal · Standard ({brief.importance.score} pts)
                          </span>
                        )}
                        <ContentLabel kind="Calculated" />
                      </div>

                      <h3 className="mt-1.5 text-base font-semibold text-zinc-900">
                        {brief.meeting.title}
                      </h3>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-600">
                        <span>{brief.meeting.location}</span>
                        <span aria-hidden="true">·</span>
                        <span>{brief.attendees.length} attendees</span>
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums">
                          {openCount} open / {overdueCount} overdue
                        </span>
                        {brief.newSinceLastMet.length > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-zinc-800">
                              {brief.newSinceLastMet.length} new since last met
                            </span>
                          </>
                        )}
                      </div>

                      <div className="mt-2 text-xs text-zinc-500">
                        <span className="font-medium text-zinc-700">Importance rationale: </span>
                        {brief.importance.reasons.join(' · ')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenBrief(brief.meeting.id)}
                      className="inline-flex items-center gap-2 rounded-md border border-zinc-900 bg-zinc-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-zinc-800 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-zinc-900"
                    >
                      <span>Open Brief</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
