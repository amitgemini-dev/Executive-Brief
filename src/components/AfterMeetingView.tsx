import React, { useEffect, useState } from 'react';
import { ArrowRight, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import {
  extractDateOnly,
  findNextMeetingWithSameGroup,
} from '../domain/briefEngine';
import type {
  AppSettings,
  Meeting,
  NextStepCapture,
  Person,
  PostMeetingCapture,
} from '../domain/types';

interface AfterMeetingViewProps {
  meetings: Meeting[];
  people: Person[];
  settings: AppSettings;
  captures: PostMeetingCapture[];
  initialMeetingId: string;
  onSaveCapture: (capture: PostMeetingCapture) => void;
  onDeleteCapture: (captureId: string) => void;
  onOpenNextBrief: (meetingId: string) => void;
}

interface DraftStep {
  id: string;
  what: string;
  ownerEmail: string;
  dueDateIso: string;
}

export const AfterMeetingView: React.FC<AfterMeetingViewProps> = ({
  meetings,
  people,
  settings,
  captures,
  initialMeetingId,
  onSaveCapture,
  onDeleteCapture,
  onOpenNextBrief,
}) => {
  const sortedMeetings = [...meetings].sort((a, b) =>
    a.startIso.localeCompare(b.startIso)
  );
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>(
    initialMeetingId || sortedMeetings[0]?.id || ''
  );

  const selectedMeeting =
    sortedMeetings.find((m) => m.id === selectedMeetingId) ?? sortedMeetings[0];

  const peopleByEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
  const meetingAttendees = (selectedMeeting?.attendeeEmails ?? []).map((email) => {
    const known = peopleByEmail.get(email.toLowerCase());
    return {
      email: email.toLowerCase(),
      name:
        known?.name ??
        email
          .split('@')[0]
          .replace(/[._]/g, ' ')
          .replace(/\b\w/g, (c) => c.toUpperCase()),
    };
  });

  const meetingDateOnly = selectedMeeting
    ? extractDateOnly(selectedMeeting.startIso)
    : '2026-11-26';

  const [decisionsText, setDecisionsText] = useState('');
  const [steps, setSteps] = useState<DraftStep[]>([
    {
      id: `step-${Date.now()}`,
      what: '',
      ownerEmail: meetingAttendees[0]?.email ?? '',
      dueDateIso: meetingDateOnly,
    },
  ]);
  const [error, setError] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (initialMeetingId && sortedMeetings.some((m) => m.id === initialMeetingId)) {
      setSelectedMeetingId(initialMeetingId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMeetingId]);

  useEffect(() => {
    setError(null);
    setSavedSuccess(null);
    const existing = captures.find((c) => c.meetingId === selectedMeetingId);
    if (existing) {
      setDecisionsText(existing.decisions.join('\n'));
      setSteps(
        existing.nextSteps.length > 0
          ? existing.nextSteps.map((s) => ({
              id: s.id,
              what: s.what,
              ownerEmail: s.ownerEmail,
              dueDateIso: s.dueDateIso,
            }))
          : [
              {
                id: `step-${Date.now()}`,
                what: '',
                ownerEmail: meetingAttendees[0]?.email ?? '',
                dueDateIso: meetingDateOnly,
              },
            ]
      );
    } else {
      setDecisionsText('');
      setSteps([
        {
          id: `step-${Date.now()}`,
          what: '',
          ownerEmail: meetingAttendees[0]?.email ?? '',
          dueDateIso: meetingDateOnly,
        },
      ]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedMeetingId]);

  const nextMeeting = selectedMeeting
    ? findNextMeetingWithSameGroup(selectedMeeting, meetings, people, settings)
    : null;

  const handleAddStep = () => {
    setSteps((prev) => [
      ...prev,
      {
        id: `step-${Date.now()}-${prev.length}`,
        what: '',
        ownerEmail: meetingAttendees[0]?.email ?? '',
        dueDateIso: meetingDateOnly,
      },
    ]);
  };

  const handleRemoveStep = (id: string) => {
    setSteps((prev) => prev.filter((s) => s.id !== id));
  };

  const validateAndSave = (): boolean => {
    if (!selectedMeeting) {
      setError('Please select a meeting.');
      return false;
    }

    const decisions = decisionsText
      .split(/\r?\n/)
      .map((d) => d.trim())
      .filter(Boolean);

    const populatedSteps = steps.filter(
      (s) => s.what.trim().length > 0 || (steps.length > 1 && !s.what.trim())
    );
    const nonEmptySteps = steps.filter((s) => s.what.trim().length > 0);

    if (decisions.length === 0 && nonEmptySteps.length === 0) {
      setError('Please record at least one decision or one next step before saving.');
      return false;
    }

    const validatedSteps: NextStepCapture[] = [];
    for (let i = 0; i < populatedSteps.length; i++) {
      const st = populatedSteps[i];
      if (!st.what.trim()) {
        setError(`Next step row ${i + 1}: please enter a description or remove the blank row.`);
        return false;
      }
      if (!st.ownerEmail) {
        setError(`Next step row ${i + 1}: please select an owner from the meeting attendees.`);
        return false;
      }
      if (!st.dueDateIso) {
        setError(`Next step row ${i + 1}: please select a due date.`);
        return false;
      }
      if (st.dueDateIso < meetingDateOnly) {
        setError(
          `Next step row ${i + 1}: due date (${st.dueDateIso}) cannot be before the meeting date (${meetingDateOnly}).`
        );
        return false;
      }

      const ownerObj = meetingAttendees.find((a) => a.email === st.ownerEmail);
      validatedSteps.push({
        id: st.id,
        what: st.what.trim(),
        ownerEmail: st.ownerEmail,
        ownerName: ownerObj?.name ?? st.ownerEmail,
        dueDateIso: st.dueDateIso,
      });
    }

    const capture: PostMeetingCapture = {
      id: `cap-${selectedMeeting.id}`,
      meetingId: selectedMeeting.id,
      meetingTitle: selectedMeeting.title,
      meetingDateIso: meetingDateOnly,
      attendeeEmails: selectedMeeting.attendeeEmails,
      decisions,
      nextSteps: validatedSteps,
      savedAtIso: new Date().toISOString(),
    };

    onSaveCapture(capture);
    setError(null);
    setSavedSuccess(
      `Saved ${decisions.length} decision(s) and ${validatedSteps.length} next step(s) locally in this browser.`
    );
    return true;
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    validateAndSave();
  };

  const handleRegenerateNextBrief = () => {
    if (!selectedMeeting) return;
    // If the user has unsaved entries, validate and save first; if already saved, jump directly
    const hasDraftContent =
      decisionsText.trim().length > 0 || steps.some((s) => s.what.trim().length > 0);
    if (hasDraftContent) {
      const ok = validateAndSave();
      if (!ok) return;
    }

    if (!nextMeeting) {
      setError(
        'No upcoming follow-up meeting with this group is scheduled yet. Add one on the Calendar screen to regenerate its brief.'
      );
      return;
    }

    onOpenNextBrief(nextMeeting.id);
  };

  return (
    <div className="space-y-8">
      <div className="border-b border-zinc-200 pb-5">
        <div className="text-xs text-zinc-500">
          Private post-meeting capture · Stored locally in this browser
        </div>
        <h1 className="mt-1.5 font-editorial text-3xl font-semibold text-zinc-900">
          After the Meeting
        </h1>
        <p className="mt-1 text-sm text-zinc-600">
          Record decisions and next steps so the next brief with this group starts directly
          from what was agreed.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-lg border border-zinc-200 bg-white p-6 space-y-6"
      >
        <div>
          <label className="block text-xs font-semibold text-zinc-800">
            Choose Meeting
            <select
              value={selectedMeetingId}
              onChange={(e) => setSelectedMeetingId(e.target.value)}
              className="mt-1.5 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            >
              {sortedMeetings.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.startIso.slice(0, 10)} {m.startIso.slice(11, 16)} — {m.title}
                </option>
              ))}
            </select>
          </label>
          {nextMeeting && (
            <div className="mt-2 text-xs text-zinc-500">
              Next scheduled meeting with this group:{' '}
              <span className="font-medium text-zinc-800">{nextMeeting.title}</span>{' '}
              <span className="font-mono tabular-nums">
                ({nextMeeting.startIso.slice(0, 10)} {nextMeeting.startIso.slice(11, 16)})
              </span>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
          >
            {error}
          </div>
        )}

        {savedSuccess && (
          <div
            role="status"
            className="flex items-center gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
          >
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>{savedSuccess}</span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-zinc-800">
            Decisions Agreed (one per line)
            <textarea
              rows={4}
              value={decisionsText}
              onChange={(e) => setDecisionsText(e.target.value)}
              placeholder={
                'Approved 12% executive pension cap for 2027 cycle.\nDeferred regional studio relocation vote until January.'
              }
              className="mt-1.5 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
            />
          </label>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-semibold text-zinc-800">Next Steps</span>
              <p className="text-xs text-zinc-500">
                Assign each action to an attendee with a due date on or after{' '}
                <span className="font-mono tabular-nums">{meetingDateOnly}</span>.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddStep}
              className="inline-flex items-center gap-1 rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Next Step</span>
            </button>
          </div>

          <div className="space-y-3">
            {steps.map((step, idx) => (
              <div
                key={step.id}
                className="grid grid-cols-1 gap-3 rounded-md border border-zinc-200 bg-stone-50 p-3 lg:grid-cols-12 lg:items-end"
              >
                <div className="lg:col-span-6">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    What (Action #{idx + 1})
                    <input
                      type="text"
                      value={step.what}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((row) =>
                            row.id === step.id ? { ...row, what: e.target.value } : row
                          )
                        )
                      }
                      placeholder="e.g. Circulate revised Q4 margin sensitivity table"
                      className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="lg:col-span-3">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    Owner
                    <select
                      value={step.ownerEmail}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((row) =>
                            row.id === step.id
                              ? { ...row, ownerEmail: e.target.value }
                              : row
                          )
                        )
                      }
                      className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    >
                      {meetingAttendees.map((att) => (
                        <option key={att.email} value={att.email}>
                          {att.name}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-medium text-zinc-600">
                    Due Date
                    <input
                      type="date"
                      min={meetingDateOnly}
                      value={step.dueDateIso}
                      onChange={(e) =>
                        setSteps((prev) =>
                          prev.map((row) =>
                            row.id === step.id
                              ? { ...row, dueDateIso: e.target.value }
                              : row
                          )
                        )
                      }
                      className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-2.5 py-1.5 text-sm font-mono text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                  </label>
                </div>

                <div className="lg:col-span-1 flex justify-end">
                  {steps.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveStep(step.id)}
                      aria-label="Remove next step"
                      className="rounded-md border border-zinc-300 bg-white p-2 text-zinc-500 hover:bg-zinc-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 pt-4">
          <button
            type="submit"
            className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-900 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            Save Locally
          </button>

          <button
            type="button"
            onClick={handleRegenerateNextBrief}
            className="inline-flex items-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <span>Regenerate the next brief</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </form>

      {/* Saved Captures Log */}
      <section className="space-y-3">
        <h2 className="font-editorial text-xl font-semibold text-zinc-900">
          Saved Post-Meeting Captures
        </h2>
        {captures.length === 0 ? (
          <div className="rounded-lg border border-zinc-200 bg-white p-5 text-sm text-zinc-600">
            No post-meeting captures saved yet.
          </div>
        ) : (
          <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
            {captures.map((cap) => (
              <div key={cap.id} className="p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-zinc-900">
                    {cap.meetingTitle}{' '}
                    <span className="font-mono text-xs font-normal text-zinc-500 tabular-nums">
                      ({cap.meetingDateIso})
                    </span>
                  </div>
                  <div className="text-xs text-zinc-600">
                    {cap.decisions.length} decision(s) · {cap.nextSteps.length} next step(s)
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onDeleteCapture(cap.id)}
                  className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap shrink-0"
                >
                  Delete Capture
                </button>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
