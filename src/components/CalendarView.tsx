import React, { useState } from 'react';
import { CalendarPlus, Plus, Star, Trash2, ArrowRight } from 'lucide-react';
import type {
  AppSettings,
  MailSourceType,
  Meeting,
  MeetingBrief,
} from '../domain/types';

interface CalendarViewProps {
  briefs: MeetingBrief[];
  activeSource: MailSourceType;
  settings: AppSettings;
  onOpenBrief: (meetingId: string) => void;
  onAddMeeting: (meeting: Meeting | Meeting[]) => void;
}

interface AttendeeInput {
  name: string;
  email: string;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  briefs,
  activeSource,
  settings,
  onOpenBrief,
  onAddMeeting,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('2026-11-27');
  const [startTime, setStartTime] = useState('14:00');
  const [durationMins, setDurationMins] = useState(60);
  const [location, setLocation] = useState('Boardroom B');
  const [attendees, setAttendees] = useState<AttendeeInput[]>([
    { name: settings.executiveName, email: `alex.morgan@${settings.executiveEmailDomain}` },
    { name: '', email: '' },
  ]);
  const [topicsText, setTopicsText] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [sampleNotice, setSampleNotice] = useState<string | null>(null);

  const thisWeek = briefs.filter(
    (b) => b.meeting.startIso.slice(0, 10) >= '2026-11-26' && b.meeting.startIso.slice(0, 10) <= '2026-12-02'
  );
  const nextWeek = briefs.filter((b) => b.meeting.startIso.slice(0, 10) >= '2026-12-03');

  const handleAddAttendeeRow = () => {
    setAttendees((prev) => [...prev, { name: '', email: '' }]);
  };

  const handleRemoveAttendeeRow = (idx: number) => {
    setAttendees((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please enter a meeting title.');
      return;
    }
    if (!date) {
      setFormError('Please choose a valid meeting date.');
      return;
    }

    const validAttendees = attendees.filter((a) => a.name.trim() && a.email.trim());
    if (validAttendees.length === 0) {
      setFormError('Please include at least one attendee with both a name and an email address.');
      return;
    }
    for (const att of validAttendees) {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(att.email.trim())) {
        setFormError(`Invalid email address for "${att.name}": ${att.email}`);
        return;
      }
    }

    const topics = topicsText
      .split(/\r?\n/)
      .map((t) => t.trim())
      .filter(Boolean);
    if (topics.length === 0) {
      setFormError('Please enter at least one agenda topic (one per line).');
      return;
    }

    const [hh, mm] = startTime.split(':').map((v) => parseInt(v, 10));
    const startDt = new Date(Date.UTC(2026, 0, 1, hh, mm));
    const endDt = new Date(startDt.getTime() + durationMins * 60000);
    const endHh = String(endDt.getUTCHours()).padStart(2, '0');
    const endMm = String(endDt.getUTCMinutes()).padStart(2, '0');

    const newMeeting: Meeting = {
      id: `user-m-${Date.now()}`,
      title: title.trim(),
      startIso: `${date}T${startTime}:00`,
      endIso: `${date}T${endHh}:${endMm}:00`,
      location: location.trim() || 'Unspecified location',
      attendeeEmails: validAttendees.map((a) => a.email.trim().toLowerCase()),
      agendaTopics: topics.slice(0, 5),
      isUserAdded: true,
    };

    onAddMeeting(newMeeting);
    setTitle('');
    setTopicsText('');
    setShowAddForm(false);
    setSampleNotice(`Added "${newMeeting.title}" to your local calendar.`);
  };

  const handleAddSampleMeetings = () => {
    const samples: Meeting[] = [
      {
        id: `user-sample-1-${Date.now()}`,
        title: 'Crestline Capital Q1 Guidance & Pension Brief',
        startIso: '2026-11-28T10:30:00',
        endIso: '2026-11-28T11:30:00',
        location: 'Boardroom B',
        attendeeEmails: [
          `alex.morgan@${settings.executiveEmailDomain}`,
          'priya.nair@meridian-media.invalid',
          'arthur.pendelton@crestline-capital.invalid',
          'claire.vance@northbridge-board.invalid',
        ],
        agendaTopics: [
          'Q4 advertising margin bridge sensitivity',
          'Executive pension cap governance commentary',
        ],
        isUserAdded: true,
      },
      {
        id: `user-sample-2-${Date.now() + 1}`,
        title: 'EuroScreen & NordicStream Q1 Syndication Check-in',
        startIso: '2026-12-05T14:00:00',
        endIso: '2026-12-05T15:00:00',
        location: 'Executive Suite',
        attendeeEmails: [
          `alex.morgan@${settings.executiveEmailDomain}`,
          'samira.haddad@meridian-media.invalid',
          'henrik.solberg@nordicstream.invalid',
          'beatrice.romano@euroscreen.invalid',
        ],
        agendaTopics: [
          'NordicStream minimum guarantee finalisation',
          'Spanish territory carve-out confirmation',
        ],
        isUserAdded: true,
      },
    ];

    const existingTitles = new Set(briefs.map((b) => b.meeting.title.toLowerCase()));
    const toAdd = samples.filter((s) => !existingTitles.has(s.title.toLowerCase()));
    if (toAdd.length > 0) {
      onAddMeeting(toAdd);
    }
    setSampleNotice(
      toAdd.length > 0
        ? `Added ${toAdd.length} sample calendar ${toAdd.length === 1 ? 'entry' : 'entries'} ("Added by you"). Click any meeting to open its brief.`
        : 'Sample calendar entries are already on your calendar.'
    );
  };

  const handlePrefillSampleForm = () => {
    setFormError(null);
    setTitle('Broadcast Guild & Editorial Standards Review');
    setDate('2026-11-29');
    setStartTime('15:00');
    setDurationMins(60);
    setLocation('Conference Suite 1');
    setAttendees([
      {
        name: settings.executiveName,
        email: `alex.morgan@${settings.executiveEmailDomain}`,
      },
      {
        name: 'Hannah Lindqvist',
        email: 'hannah.lindqvist@meridian-media.invalid',
      },
      {
        name: 'Martin Kowalski',
        email: 'martin.kowalski@bjg-union.invalid',
      },
    ]);
    setTopicsText('Night-shift allowance settlement\nFreelance parity audit');
  };

  const renderGroup = (label: string, items: MeetingBrief[]) => (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-editorial text-xl font-semibold text-zinc-900">{label}</h2>
        <span className="text-xs font-mono text-zinc-500 tabular-nums">
          {items.length} {items.length === 1 ? 'meeting' : 'meetings'}
        </span>
      </div>

      {items.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-white p-6 text-sm text-zinc-500">
          No meetings scheduled in this window.
        </div>
      ) : (
        <div className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 bg-white">
          {items.map((b) => (
            <button
              key={b.meeting.id}
              type="button"
              onClick={() => onOpenBrief(b.meeting.id)}
              className="flex w-full flex-col gap-3 p-5 text-left transition-colors hover:bg-stone-50 sm:flex-row sm:items-center sm:justify-between focus-visible:outline-2 focus-visible:outline-zinc-900"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                  <span className="font-mono font-medium text-zinc-800 tabular-nums">
                    {b.meeting.startIso.slice(0, 10)} · {b.meeting.startIso.slice(11, 16)}–
                    {b.meeting.endIso.slice(11, 16)}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">Ready by {b.readyByDisplay}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {b.meeting.isUserAdded
                      ? 'Added by you'
                      : activeSource === 'demo'
                      ? 'SIMULATED - synthetic data'
                      : 'Calendar'}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {b.importance.isImportant && (
                    <span className="inline-flex items-center gap-1 rounded-sm border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900 whitespace-nowrap shrink-0">
                      <Star className="h-3 w-3 fill-amber-600 text-amber-700" />
                      <span>Important</span>
                    </span>
                  )}
                  <span className="text-base font-semibold text-zinc-900">
                    {b.meeting.title}
                  </span>
                </div>

                <div className="text-xs text-zinc-600">
                  {b.meeting.location} · {b.attendees.map((a) => a.name).join(', ')}
                </div>
              </div>

              <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 shrink-0">
                <span>View Brief</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </div>
            </button>
          ))}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-zinc-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="text-xs text-zinc-500">
            {activeSource === 'demo'
              ? 'SIMULATED - synthetic data · Demonstration calendar + local meetings added by you'
              : 'Local calendar workspace · Real Google Calendar is never accessed'}
          </div>
          <h1 className="mt-1.5 font-editorial text-3xl font-semibold text-zinc-900">
            Two-Week Calendar
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleAddSampleMeetings}
            className="inline-flex items-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-zinc-50 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add Sample Meetings</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="inline-flex items-center gap-2 rounded-md bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <CalendarPlus className="h-4 w-4" />
            <span>{showAddForm ? 'Close Form' : 'Add Meeting'}</span>
          </button>
        </div>
      </div>

      {sampleNotice && (
        <div
          role="status"
          className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          {sampleNotice}
        </div>
      )}

      {showAddForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-lg border border-zinc-200 bg-white p-6 space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-zinc-900">
                Add a Meeting to Local Calendar
              </h2>
              <p className="mt-1 text-xs text-zinc-500">
                Stored privately in this browser. Matched against your active mail source by
                attendee email addresses.
              </p>
            </div>
            <button
              type="button"
              onClick={handlePrefillSampleForm}
              className="rounded-md border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Fill Sample Entry
            </button>
          </div>

          {formError && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
            >
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-zinc-700">
                Meeting Title
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Q1 Syndication & Board Update"
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm font-mono text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-xs font-medium text-zinc-700">
                Start
                <input
                  type="time"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-2.5 py-2 text-sm font-mono text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>
              <label className="block text-xs font-medium text-zinc-700">
                Minutes
                <input
                  type="number"
                  min={15}
                  max={240}
                  step={15}
                  value={durationMins}
                  onChange={(e) => setDurationMins(Number(e.target.value) || 60)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-2.5 py-2 text-sm font-mono text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-zinc-700">
                Location
                <input
                  type="text"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>

              <label className="mt-4 block text-xs font-medium text-zinc-700">
                Agenda Topics (one per line)
                <textarea
                  rows={3}
                  value={topicsText}
                  onChange={(e) => setTopicsText(e.target.value)}
                  placeholder={'Q1 pricing floor\nRegional bulletin compliance'}
                  className="mt-1 w-full rounded-md border border-zinc-300 px-3 py-2 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                />
              </label>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-700">
                  Attendees (Name &amp; Email)
                </span>
                <button
                  type="button"
                  onClick={handleAddAttendeeRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-700 hover:text-zinc-900"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Attendee</span>
                </button>
              </div>
              <div className="mt-2 space-y-2">
                {attendees.map((att, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Full name"
                      value={att.name}
                      onChange={(e) =>
                        setAttendees((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, name: e.target.value } : row
                          )
                        )
                      }
                      className="w-2/5 rounded-md border border-zinc-300 px-2.5 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                    <input
                      type="email"
                      placeholder="email@organisation.invalid"
                      value={att.email}
                      onChange={(e) =>
                        setAttendees((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, email: e.target.value } : row
                          )
                        )
                      }
                      className="flex-1 rounded-md border border-zinc-300 px-2.5 py-1.5 text-sm text-zinc-900 focus:border-zinc-900 focus:outline-none"
                    />
                    {attendees.length > 1 && (
                      <button
                        type="button"
                        onClick={() => handleRemoveAttendeeRow(idx)}
                        aria-label="Remove attendee"
                        className="rounded-md border border-zinc-200 p-1.5 text-zinc-500 hover:bg-zinc-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-zinc-100 pt-4">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="rounded-md border border-zinc-300 bg-white px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-md bg-zinc-900 px-4 py-2 text-xs font-medium text-white hover:bg-zinc-800"
            >
              Save Meeting
            </button>
          </div>
        </form>
      )}

      {renderGroup('This Week (26 Nov – 2 Dec 2026)', thisWeek)}
      {renderGroup('Next Week (3 Dec – 9 Dec 2026)', nextWeek)}
    </div>
  );
};
