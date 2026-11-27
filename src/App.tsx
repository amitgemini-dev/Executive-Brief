import React, { useEffect, useMemo, useState } from 'react';
import { Lock, Menu, X } from 'lucide-react';
import { AfterMeetingView } from './components/AfterMeetingView';
import { BriefView } from './components/BriefView';
import { CalendarView } from './components/CalendarView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { SettingsView } from './components/SettingsView';
import { SourceCitationModal } from './components/SourceCitationModal';
import { SourcesView } from './components/SourcesView';
import { TodayView } from './components/TodayView';
import { buildMeetingBrief } from './domain/briefEngine';
import {
  DEFAULT_SETTINGS,
  DEMO_NOW_ISO,
  DEMO_SEED,
  DEMO_TODAY_DATE,
  generateDemoDataset,
} from './domain/demoData';
import {
  DemoMailSource,
  GmailReadOnlyMailSource,
  ImportedMailSource,
} from './domain/mailSources';
import type {
  AppSettings,
  MailRecord,
  MailSourceType,
  Meeting,
  PostMeetingCapture,
} from './domain/types';
import {
  checkStorageAvailable,
  clearFetchedAndImportedRecords,
  loadCaptures,
  loadDoneIds,
  loadGmailRecords,
  loadImportedRecords,
  loadSettings,
  loadSourceType,
  loadUserMeetings,
  resetAllLocalData,
  saveCaptures,
  saveDoneIds,
  saveGmailRecords,
  saveImportedRecords,
  saveSettings,
  saveSourceType,
  saveUserMeetings,
} from './state/storage';

type Screen = 'today' | 'calendar' | 'brief' | 'after_meeting' | 'sources' | 'settings';

export default function App() {
  const demoData = useMemo(() => generateDemoDataset(DEMO_SEED), []);

  const [storageWarning, setStorageWarning] = useState<string | null>(() => {
    const check = checkStorageAvailable();
    return check.available ? null : check.error;
  });

  const [activeScreen, setActiveScreen] = useState<Screen>('today');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [activeSource, setActiveSource] = useState<MailSourceType>(() => loadSourceType());
  const [gmailRecords, setGmailRecords] = useState<MailRecord[]>(() => loadGmailRecords());
  const [importedRecords, setImportedRecords] = useState<MailRecord[]>(() =>
    loadImportedRecords()
  );
  const [userMeetings, setUserMeetings] = useState<Meeting[]>(() => loadUserMeetings());
  const [captures, setCaptures] = useState<PostMeetingCapture[]>(() => loadCaptures());
  const [doneIds, setDoneIds] = useState<string[]>(() => loadDoneIds());

  const [selectedMeetingId, setSelectedMeetingId] = useState<string>(
    () => demoData.meetings[0]?.id ?? ''
  );
  const [afterMeetingTargetId, setAfterMeetingTargetId] = useState<string>(
    () => demoData.meetings[0]?.id ?? ''
  );

  // Source fetching state
  const [activeSourceRecords, setActiveSourceRecords] = useState<MailRecord[]>(
    () => demoData.records
  );
  const [gmailLoading, setGmailLoading] = useState(false);
  const [gmailError, setGmailError] = useState<string | null>(null);
  const [gmailWarning, setGmailWarning] = useState<string | null>(null);

  // Citation modal state
  const [citationTarget, setCitationTarget] = useState<{
    record: MailRecord;
    quote?: string;
  } | null>(null);

  // Confirmation dialog states
  const [confirmClearFetchedOpen, setConfirmClearFetchedOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  const allMeetings = useMemo(
    () =>
      [...demoData.meetings, ...userMeetings].sort((a, b) =>
        a.startIso.localeCompare(b.startIso)
      ),
    [demoData.meetings, userMeetings]
  );

  const allAttendeeEmails = useMemo(
    () =>
      Array.from(
        new Set(allMeetings.flatMap((m) => m.attendeeEmails.map((e) => e.toLowerCase())))
      ),
    [allMeetings]
  );

  // Load records strictly from the single active MailSource (never mixing sources silently)
  useEffect(() => {
    let cancelled = false;

    const loadFromActiveSource = async () => {
      if (activeSource === 'demo') {
        const source = new DemoMailSource(demoData.records);
        const res = await source.fetchMessages(
          allAttendeeEmails,
          settings.lookbackMonths,
          DEMO_TODAY_DATE
        );
        if (!cancelled) {
          setActiveSourceRecords(res.records);
        }
      } else if (activeSource === 'import') {
        const source = new ImportedMailSource(importedRecords);
        const res = await source.fetchMessages(
          allAttendeeEmails,
          settings.lookbackMonths,
          DEMO_TODAY_DATE
        );
        if (!cancelled) {
          setActiveSourceRecords(res.records);
        }
      } else if (activeSource === 'gmail') {
        // Use local copy stored in browser so briefs work seamlessly on reload
        setActiveSourceRecords(gmailRecords);
      }
    };

    void loadFromActiveSource();
    return () => {
      cancelled = true;
    };
  }, [
    activeSource,
    demoData.records,
    importedRecords,
    gmailRecords,
    allAttendeeEmails,
    settings.lookbackMonths,
  ]);

  const localDoneSet = useMemo(() => new Set(doneIds), [doneIds]);

  const allBriefs = useMemo(
    () =>
      allMeetings.map((meeting) =>
        buildMeetingBrief({
          meeting,
          allMeetings,
          records: activeSourceRecords,
          people: demoData.people,
          settings,
          captures,
          localDoneIds: localDoneSet,
          referenceNowIso: DEMO_NOW_ISO,
        })
      ),
    [
      allMeetings,
      activeSourceRecords,
      demoData.people,
      settings,
      captures,
      localDoneSet,
    ]
  );

  const todayBriefs = useMemo(
    () => allBriefs.filter((b) => b.meeting.startIso.startsWith(DEMO_TODAY_DATE)),
    [allBriefs]
  );

  const selectedBrief =
    allBriefs.find((b) => b.meeting.id === selectedMeetingId) ?? allBriefs[0];

  const sourceBannerText =
    activeSource === 'gmail'
      ? 'Using your Gmail records - read only'
      : activeSource === 'import'
      ? 'Using your imported records - local only'
      : 'Demonstration Mode - Synthetic Data';

  const handlePersist = (err: string | null) => {
    if (err) setStorageWarning(err);
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    handlePersist(saveSettings(next));
  };

  const handleSelectSource = async (nextSource: MailSourceType) => {
    setGmailError(null);
    setGmailWarning(null);

    if (nextSource === 'demo') {
      setActiveSource('demo');
      handlePersist(saveSourceType('demo'));
      return;
    }

    if (nextSource === 'import') {
      setActiveSource('import');
      handlePersist(saveSourceType('import'));
      return;
    }

    // Gmail source: fetch read-only from server
    setGmailLoading(true);
    const gmailSource = new GmailReadOnlyMailSource();
    const result = await gmailSource.fetchMessages(
      allAttendeeEmails,
      settings.lookbackMonths,
      DEMO_TODAY_DATE
    );
    setGmailLoading(false);

    if (result.error) {
      setGmailError(result.error);
      // Stay on demonstration data when no Gmail connection is available
      setActiveSource('demo');
      handlePersist(saveSourceType('demo'));
      return;
    }

    if (result.warning) {
      setGmailWarning(result.warning);
    }

    setGmailRecords(result.records);
    handlePersist(saveGmailRecords(result.records));
    setActiveSource('gmail');
    handlePersist(saveSourceType('gmail'));
  };

  const handleAddImportedRecords = (newRecords: MailRecord[]) => {
    const updated = [...importedRecords, ...newRecords];
    setImportedRecords(updated);
    handlePersist(saveImportedRecords(updated));
    setActiveSource('import');
    handlePersist(saveSourceType('import'));
    setGmailError(null);
    setGmailWarning(null);
  };

  const handleConfirmClearFetched = () => {
    clearFetchedAndImportedRecords();
    setGmailRecords([]);
    setImportedRecords([]);
    if (activeSource !== 'demo') {
      setActiveSource('demo');
      handlePersist(saveSourceType('demo'));
    }
    setConfirmClearFetchedOpen(false);
  };

  const handleAddMeeting = (meetingOrList: Meeting | Meeting[]) => {
    const incoming = Array.isArray(meetingOrList) ? meetingOrList : [meetingOrList];
    setUserMeetings((prev) => {
      const updated = [...prev, ...incoming];
      handlePersist(saveUserMeetings(updated));
      return updated;
    });
  };

  const handleTogglePromiseDone = (promiseId: string) => {
    const exists = doneIds.includes(promiseId);
    const updated = exists
      ? doneIds.filter((id) => id !== promiseId)
      : [...doneIds, promiseId];
    setDoneIds(updated);
    handlePersist(saveDoneIds(updated));
  };

  const handleSaveCapture = (capture: PostMeetingCapture) => {
    const updated = [
      ...captures.filter((c) => c.meetingId !== capture.meetingId),
      capture,
    ];
    setCaptures(updated);
    handlePersist(saveCaptures(updated));
  };

  const handleDeleteCapture = (captureId: string) => {
    const updated = captures.filter((c) => c.id !== captureId);
    setCaptures(updated);
    handlePersist(saveCaptures(updated));
  };

  const handleConfirmReset = () => {
    resetAllLocalData();
    setSettings(DEFAULT_SETTINGS);
    setActiveSource('demo');
    setGmailRecords([]);
    setImportedRecords([]);
    setUserMeetings([]);
    setCaptures([]);
    setDoneIds([]);
    setGmailError(null);
    setGmailWarning(null);
    setSelectedMeetingId(demoData.meetings[0]?.id ?? '');
    setConfirmResetOpen(false);
    setActiveScreen('today');
  };

  const navigateToBrief = (meetingId: string) => {
    setSelectedMeetingId(meetingId);
    setActiveScreen('brief');
    setMobileMenuOpen(false);
  };

  const navItems: Array<{ id: Screen; label: string }> = [
    { id: 'today', label: 'Today' },
    { id: 'calendar', label: 'Calendar' },
    { id: 'brief', label: 'Brief' },
    { id: 'after_meeting', label: 'After Meeting' },
    { id: 'sources', label: 'Sources' },
  ];

  return (
    <div className="min-h-screen bg-[#F8F7F4] text-zinc-900 flex flex-col">
      {/* Top Bar Contract: [Brand title] — [5 concise nav links] — [1 primary action] */}
      <header className="border-b border-zinc-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveScreen('today')}
            className="font-editorial text-lg font-semibold tracking-tight text-zinc-900 whitespace-nowrap shrink-0 text-left focus-visible:outline-2 focus-visible:outline-zinc-900"
          >
            Executive Brief
          </button>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {navItems.map((item) => {
              const isActive = activeScreen === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveScreen(item.id)}
                  className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-zinc-900 ${
                    isActive
                      ? 'border-zinc-900 text-zinc-900'
                      : 'border-transparent text-zinc-600 hover:text-zinc-900'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => {
                setActiveScreen('settings');
                setMobileMenuOpen(false);
              }}
              className={`rounded-md border px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-zinc-900 ${
                activeScreen === 'settings'
                  ? 'border-zinc-900 bg-zinc-900 text-white'
                  : 'border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50'
              }`}
            >
              Settings
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="Toggle navigation menu"
              className="rounded-md border border-zinc-300 p-1.5 text-zinc-700 md:hidden"
            >
              {mobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Mobile navigation drawer */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-zinc-200 bg-white px-4 py-2 md:hidden flex flex-col gap-1"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveScreen(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`rounded-md px-3 py-2 text-left text-sm font-medium ${
                  activeScreen === item.id
                    ? 'bg-zinc-100 text-zinc-900'
                    : 'text-zinc-600 hover:bg-zinc-50'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Persistent Active Source & Privacy Banner on every screen */}
      <div
        role="region"
        aria-label="Active source and privacy status"
        className={`border-b px-4 py-2 text-xs sm:px-6 ${
          activeSource === 'gmail'
            ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
            : activeSource === 'import'
            ? 'border-blue-200 bg-blue-50 text-blue-900'
            : 'border-amber-200 bg-amber-50/80 text-amber-950'
        }`}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 font-medium">
            <span>{sourceBannerText}</span>
            {activeSource === 'demo' && (
              <>
                <span aria-hidden="true">·</span>
                <span>SIMULATED - synthetic data</span>
              </>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 font-semibold tracking-wide">
            <Lock className="h-3.5 w-3.5 shrink-0" />
            <span>PRIVATE · Local to this browser · No external sharing</span>
          </div>
        </div>
      </div>

      {storageWarning && (
        <div
          role="alert"
          className="border-b border-red-200 bg-red-50 px-4 py-2 text-xs font-medium text-red-900 sm:px-6"
        >
          <div className="mx-auto max-w-6xl">{storageWarning}</div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        {activeScreen === 'today' && (
          <TodayView
            todayBriefs={todayBriefs}
            settings={settings}
            activeSource={activeSource}
            referenceNowIso={DEMO_NOW_ISO}
            onOpenBrief={navigateToBrief}
          />
        )}

        {activeScreen === 'calendar' && (
          <CalendarView
            briefs={allBriefs}
            activeSource={activeSource}
            settings={settings}
            onOpenBrief={navigateToBrief}
            onAddMeeting={handleAddMeeting}
          />
        )}

        {activeScreen === 'brief' && selectedBrief && (
          <BriefView
            brief={selectedBrief}
            allBriefs={allBriefs}
            settings={settings}
            activeSource={activeSource}
            sourceBannerText={sourceBannerText}
            localDoneIds={localDoneSet}
            onSelectMeeting={(id) => setSelectedMeetingId(id)}
            onTogglePromiseDone={handleTogglePromiseDone}
            onOpenCitation={(record, quote) => setCitationTarget({ record, quote })}
            onBackToToday={() => setActiveScreen('today')}
            onGoToAfterMeeting={(id) => {
              setAfterMeetingTargetId(id);
              setActiveScreen('after_meeting');
            }}
          />
        )}

        {activeScreen === 'after_meeting' && (
          <AfterMeetingView
            meetings={allMeetings}
            people={demoData.people}
            settings={settings}
            captures={captures}
            initialMeetingId={afterMeetingTargetId}
            onSaveCapture={handleSaveCapture}
            onDeleteCapture={handleDeleteCapture}
            onOpenNextBrief={navigateToBrief}
          />
        )}

        {activeScreen === 'sources' && (
          <SourcesView
            activeSource={activeSource}
            gmailRecords={gmailRecords}
            importedRecords={importedRecords}
            demoRecordsCount={demoData.records.length}
            lookbackMonths={settings.lookbackMonths}
            gmailLoading={gmailLoading}
            gmailError={gmailError}
            gmailWarning={gmailWarning}
            onSelectSource={(src) => void handleSelectSource(src)}
            onAddImportedRecords={handleAddImportedRecords}
            onRequestClearFetched={() => setConfirmClearFetchedOpen(true)}
          />
        )}

        {activeScreen === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onRequestReset={() => setConfirmResetOpen(true)}
          />
        )}
      </main>

      {/* Modals */}
      <SourceCitationModal
        record={citationTarget?.record ?? null}
        highlightSentence={citationTarget?.quote}
        onClose={() => setCitationTarget(null)}
      />

      <ConfirmDialog
        open={confirmClearFetchedOpen}
        title="Remove all fetched and imported records?"
        description="This will permanently delete all local Gmail copies and imported email records stored in this browser. Your demonstration dataset remains intact."
        confirmLabel="Remove all fetched records"
        destructive
        onConfirm={handleConfirmClearFetched}
        onCancel={() => setConfirmClearFetchedOpen(false)}
      />

      <ConfirmDialog
        open={confirmResetOpen}
        title="Reset to demonstration data?"
        description="This will clear all post-meeting captures, user-added meetings, local done marks, imported/fetched records, and restore all Settings to their demonstration defaults."
        confirmLabel="Reset to demonstration data"
        destructive
        onConfirm={handleConfirmReset}
        onCancel={() => setConfirmResetOpen(false)}
      />
    </div>
  );
}
