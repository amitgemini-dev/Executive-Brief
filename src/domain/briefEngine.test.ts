import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildMeetingBrief,
  computeBriefReadyTime,
  evaluateMeetingImportance,
  extractPromisesFromRecords,
  findNextMeetingWithSameGroup,
  resolveDueDateFromPhrase,
} from './briefEngine.ts';
import {
  DEFAULT_SETTINGS,
  DEMO_NOW_ISO,
  DEMO_SEED,
  generateDemoDataset,
} from './demoData.ts';
import { parseCsvImport, parseEmlOrTextImport } from './parsers.ts';

test('seeded demo dataset is deterministic across invocations', () => {
  const a = generateDemoDataset(DEMO_SEED);
  const b = generateDemoDataset(DEMO_SEED);
  assert.deepEqual(a, b);
  assert.equal(a.people.length, 20);
  assert.equal(a.records.length, 44);
  assert.equal(a.meetings.length, 16);
  const todayMeetings = a.meetings.filter((m) => m.startIso.startsWith('2026-11-26'));
  assert.equal(todayMeetings.length, 8);
});

test('importance scoring marks at least 6 today meetings important and 2 internal-only not important', () => {
  const { people, meetings } = generateDemoDataset(DEMO_SEED);
  const peopleByEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
  const todayMeetings = meetings.filter((m) => m.startIso.startsWith('2026-11-26'));

  const evaluations = todayMeetings.map((m) => ({
    meeting: m,
    eval: evaluateMeetingImportance(m, DEFAULT_SETTINGS, peopleByEmail),
  }));

  const important = evaluations.filter((e) => e.eval.isImportant);
  const notImportant = evaluations.filter((e) => !e.eval.isImportant);

  assert.ok(important.length >= 6, `Expected >= 6 important meetings, got ${important.length}`);
  assert.ok(
    notImportant.length >= 2,
    `Expected >= 2 non-important meetings, got ${notImportant.length}`
  );
  for (const item of important) {
    assert.ok(item.eval.reasons.length > 0);
  }
});

test('brief-ready time subtracts lead time accurately', () => {
  const r1 = computeBriefReadyTime('2026-11-26T09:00:00', 60);
  assert.equal(r1.readyByDisplay, '08:00');
  const r2 = computeBriefReadyTime('2026-11-26T10:15:00', 90);
  assert.equal(r2.readyByDisplay, '08:45');
});

test('due date resolver handles relative and explicit phrases against message date', () => {
  assert.equal(
    resolveDueDateFromPhrase('We will share our proposal by Friday.', '2026-11-23'),
    '2026-11-27'
  );
  assert.equal(
    resolveDueDateFromPhrase('I will confirm the budget by 20 November.', '2026-11-10'),
    '2026-11-20'
  );
  assert.equal(
    resolveDueDateFromPhrase('Henrik will confirm by end of month.', '2026-11-20'),
    '2026-11-30'
  );
  assert.equal(
    resolveDueDateFromPhrase('I am going to review the audit within two weeks.', '2026-11-10'),
    '2026-11-24'
  );
  assert.equal(resolveDueDateFromPhrase('I will circulate the brief.', '2026-11-21'), null);
});

test('promise extraction excludes requests and conditionals and merges restated promises', () => {
  const { people, records } = generateDemoDataset(DEMO_SEED);
  const promises = extractPromisesFromRecords(records, people, DEFAULT_SETTINGS, DEMO_NOW_ISO);

  assert.ok(promises.length >= 14, `Expected >= 14 promises, got ${promises.length}`);

  // Request and conditional must NEVER appear as promises
  const quotes = promises.map((p) => p.quote.toLowerCase());
  assert.ok(!quotes.some((q) => q.includes('could you send')));
  assert.ok(!quotes.some((q) => q.includes('would you share')));
  assert.ok(!quotes.some((q) => q.includes('can you confirm')));
  assert.ok(!quotes.some((q) => q.includes('we will escalate if')));
  assert.ok(!quotes.some((q) => q.includes('unless the documentary')));

  // Restated board observer promise must merge into 1 entry citing 2 source records
  const observerPromises = promises.filter((p) =>
    p.quote.toLowerCase().includes('independent board observer')
  );
  assert.equal(observerPromises.length, 1);
  assert.equal(observerPromises[0].mergedSourceIds.length, 2);
  assert.equal(observerPromises[0].dueDateIso, '2026-11-28');

  // Verify status variety: DONE on time, DONE late, OVERDUE, OPEN, no due date
  assert.ok(promises.some((p) => p.status === 'DONE' && !p.isLate));
  assert.ok(promises.some((p) => p.status === 'DONE' && p.isLate));
  assert.ok(promises.some((p) => p.status === 'OVERDUE' && p.overdueDays > 0));
  assert.ok(promises.some((p) => p.status === 'OPEN' && p.dueDateIso !== null));
  assert.ok(promises.some((p) => p.status === 'OPEN' && p.dueDateIso === null));
});

test('brief builder detects gaps, new since last met, and post-meeting capture propagation', () => {
  const { people, meetings, records } = generateDemoDataset(DEMO_SEED);
  const boardMeeting = meetings.find((m) => m.id === 'm-01')!;
  const boardFollowUp = findNextMeetingWithSameGroup(
    boardMeeting,
    meetings,
    people,
    DEFAULT_SETTINGS
  )!;
  assert.equal(boardFollowUp.id, 'm-11');

  const boardBrief = buildMeetingBrief({
    meeting: boardMeeting,
    allMeetings: meetings,
    records,
    people,
    settings: DEFAULT_SETTINGS,
    captures: [],
    localDoneIds: new Set(),
    referenceNowIso: DEMO_NOW_ISO,
  });

  // Nadia Okafor has no history -> unconfirmed
  const nadia = boardBrief.attendees.find((a) => a.email.includes('nadia.okafor'));
  assert.equal(nadia?.hasHistory, false);
  // Topic 3 has no records -> unconfirmed
  const capTopic = boardBrief.agendaCoverage.find((t) =>
    t.topic.includes('capital allocation')
  );
  assert.equal(capTopic?.confirmed, false);
  assert.ok(boardBrief.newSinceLastMet.length >= 2);

  // Save post-meeting capture and regenerate next brief
  const nextBrief = buildMeetingBrief({
    meeting: boardFollowUp,
    allMeetings: meetings,
    records,
    people,
    settings: DEFAULT_SETTINGS,
    captures: [
      {
        id: 'cap-1',
        meetingId: boardMeeting.id,
        meetingTitle: boardMeeting.title,
        meetingDateIso: '2026-11-26',
        attendeeEmails: boardMeeting.attendeeEmails,
        decisions: ['Approved 12% executive pension cap for 2027 cycle.'],
        nextSteps: [
          {
            id: 'step-1',
            what: 'Issue final Q4 margin sensitivity note to Crestline.',
            ownerName: 'Priya Nair',
            ownerEmail: 'priya.nair@meridian-media.invalid',
            dueDateIso: '2026-11-29',
          },
        ],
        savedAtIso: '2026-11-26T10:05:00',
      },
    ],
    localDoneIds: new Set(),
    referenceNowIso: DEMO_NOW_ISO,
  });

  assert.ok(
    nextBrief.discussedLastTime.some(
      (d) =>
        d.citationLabel === 'Your post-meeting capture' &&
        d.text.includes('12% executive pension cap')
    )
  );
  assert.ok(
    nextBrief.whatIOwe.some(
      (p) =>
        p.sourceCitationLabel === 'Your post-meeting capture' &&
        p.quote.includes('Q4 margin sensitivity note')
    )
  );
});

test('CSV and EML parsers report clear column and row errors', () => {
  const badCsvMissingCol = parseCsvImport('date,from,to,body\n2026-11-01,a@b.invalid,c@d.invalid,Hello');
  assert.ok(badCsvMissingCol.error?.includes('subject'));

  const badCsvRow = parseCsvImport(
    'date,from,to,subject,body\nnot-a-date,a@b.invalid,c@d.invalid,Hi,Body text',
    'test.csv'
  );
  assert.ok(badCsvRow.error?.includes('Row 2'));
  assert.ok(badCsvRow.error?.includes('date'));

  const goodCsv = parseCsvImport(
    'date,from,to,subject,body\n2026-11-20,"Alex <alex@meridian-media.invalid>",claire@northbridge-board.invalid,Update,"I will send the note by Friday."'
  );
  assert.equal(goodCsv.error, undefined);
  assert.equal(goodCsv.records.length, 1);
  assert.equal(goodCsv.records[0].originLabel, 'added by you');

  const badEml = parseEmlOrTextImport('Just random text without headers');
  assert.ok(badEml.error?.includes('missing email headers'));
});
