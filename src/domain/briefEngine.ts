import type {
  AgendaCoverageItem,
  AppSettings,
  AttendeeProfile,
  ExtractedPromise,
  ImportanceEvaluation,
  MailRecord,
  Meeting,
  MeetingBrief,
  NewSinceLastMetItem,
  Person,
  PostMeetingCapture,
  PromiseSide,
  UpdateFlag,
} from './types';

const COMMITMENT_VERBS = [
  'send',
  'share',
  'confirm',
  'circulate',
  'prepare',
  'review',
  'deliver',
  'provide',
  'draft',
  'submit',
  'publish',
  'schedule',
  'update',
  'finalise',
  'finalize',
  'resolve',
  'issue',
  'sign',
  'approve',
];

const COMPLETION_PHRASES = [
  'attached',
  'sent',
  'as promised',
  'enclosed',
  'circulated',
  'completed',
  'uploaded',
  'signed off',
];

const STOPWORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'that',
  'this',
  'from',
  'your',
  'our',
  'will',
  'shall',
  'have',
  'been',
  'into',
  'over',
  'about',
  'before',
  'after',
  'ahead',
  'week',
  'month',
  'today',
  'tomorrow',
  'friday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'saturday',
  'sunday',
  'november',
  'october',
  'december',
  'september',
  'august',
  'july',
  'june',
  'may',
  'april',
  'march',
  'february',
  'january',
  'going',
  'send',
  'share',
  'confirm',
  'circulate',
  'prepare',
  'review',
  'deliver',
  'provide',
  'attached',
  'promised',
  'please',
  'could',
  'would',
]);

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const WEEKDAYS: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function extractDateOnly(iso: string): string {
  return iso.slice(0, 10);
}

export function parseDateParts(dateStr: string): { y: number; m: number; d: number } {
  const clean = extractDateOnly(dateStr);
  const [y, m, d] = clean.split('-').map((v) => parseInt(v, 10));
  return { y, m, d };
}

export function formatIsoDate(y: number, m: number, d: number): string {
  return `${y}-${pad2(m)}-${pad2(d)}`;
}

export function addDaysToIso(dateStr: string, days: number): string {
  const { y, m, d } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function diffDaysIso(laterDateStr: string, earlierDateStr: string): number {
  const a = parseDateParts(laterDateStr);
  const b = parseDateParts(earlierDateStr);
  const utcA = Date.UTC(a.y, a.m - 1, a.d);
  const utcB = Date.UTC(b.y, b.m - 1, b.d);
  return Math.round((utcA - utcB) / 86400000);
}

export function subtractMonthsIso(dateStr: string, months: number): string {
  const { y, m, d } = parseDateParts(dateStr);
  const dt = new Date(Date.UTC(y, m - 1 - months, d));
  return formatIsoDate(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function computeBriefReadyTime(
  meetingStartIso: string,
  leadTimeMinutes: number
): { readyByIso: string; readyByDisplay: string } {
  const [datePart, timePart = '09:00:00'] = meetingStartIso.split('T');
  const { y, m, d } = parseDateParts(datePart);
  const [hh, mm, ss = 0] = timePart.split(':').map((v) => parseInt(v, 10));
  const totalUtc = Date.UTC(y, m - 1, d, hh, mm, ss) - leadTimeMinutes * 60000;
  const res = new Date(totalUtc);
  const resDate = formatIsoDate(
    res.getUTCFullYear(),
    res.getUTCMonth() + 1,
    res.getUTCDate()
  );
  const resTime = `${pad2(res.getUTCHours())}:${pad2(res.getUTCMinutes())}`;
  const readyByIso = `${resDate}T${resTime}:00`;
  const readyByDisplay = resDate === datePart ? resTime : `${resDate} ${resTime}`;
  return { readyByIso, readyByDisplay };
}

export function isSideMySide(
  email: string,
  name: string,
  settings: AppSettings,
  peopleByEmail: Map<string, Person>
): boolean {
  const lowerEmail = email.trim().toLowerCase();
  const lowerName = name.trim().toLowerCase();
  if (lowerName && lowerName === settings.executiveName.trim().toLowerCase()) {
    return true;
  }
  const person = peopleByEmail.get(lowerEmail);
  if (person) {
    return person.isInternal;
  }
  const domain = settings.executiveEmailDomain.trim().toLowerCase();
  if (domain && lowerEmail.endsWith(`@${domain}`)) {
    return true;
  }
  return false;
}

export function evaluateMeetingImportance(
  meeting: Meeting,
  settings: AppSettings,
  peopleByEmail: Map<string, Person>
): ImportanceEvaluation {
  const rule = settings.importanceRule;
  let score = 0;
  const reasons: string[] = [];

  const attendeeProfiles = meeting.attendeeEmails.map((email) => {
    const known = peopleByEmail.get(email.toLowerCase());
    const internal = isSideMySide(email, known?.name ?? '', settings, peopleByEmail);
    return { email, known, internal };
  });

  const externalCount = attendeeProfiles.filter((a) => !a.internal).length;
  if (externalCount > 0) {
    score += rule.externalAttendeeScore;
    reasons.push(
      `External ${externalCount === 1 ? 'attendee' : 'attendees'} (+${rule.externalAttendeeScore})`
    );
  }

  const haystack = `${meeting.title} ${meeting.agendaTopics.join(' ')}`.toLowerCase();
  const matchedKeywords = rule.keywords.filter((kw) => {
    const trimmed = kw.trim().toLowerCase();
    if (!trimmed) return false;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`\\b${escaped}\\b`, 'i').test(haystack);
  });

  if (matchedKeywords.length > 0) {
    score += rule.keywordScore;
    reasons.push(
      `Keyword match: ${matchedKeywords.slice(0, 3).join(', ')} (+${rule.keywordScore})`
    );
  }

  const hasSeniority4Or5 = attendeeProfiles.some(
    (a) => a.known && (a.known.seniority === 4 || a.known.seniority === 5)
  );
  if (hasSeniority4Or5) {
    score += rule.seniority4Or5Score;
    reasons.push(`Seniority 4 or 5 attendee (+${rule.seniority4Or5Score})`);
  }

  if (meeting.attendeeEmails.length >= rule.largeGroupThreshold) {
    score += rule.largeGroupScore;
    reasons.push(
      `${meeting.attendeeEmails.length} attendees (${rule.largeGroupThreshold}+ threshold, +${rule.largeGroupScore})`
    );
  }

  if (reasons.length === 0) {
    reasons.push('Internal-only routine meeting (0 points)');
  }

  return {
    score,
    isImportant: score >= rule.importantThreshold,
    reasons,
  };
}

export function extractKeywords(text: string): string[] {
  const cleaned = text
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOPWORDS.has(w));
  return Array.from(new Set(cleaned));
}

export function resolveDueDateFromPhrase(
  sentence: string,
  messageDateIso: string
): string | null {
  const baseDate = extractDateOnly(messageDateIso);
  const { y, m, d } = parseDateParts(baseDate);
  const lower = sentence.toLowerCase();

  // "within N weeks" / "within two weeks" / "within one week" / "within N days"
  const withinMatch = lower.match(
    /\bwithin\s+(one|two|three|four|\d+)\s+(day|days|week|weeks)\b/
  );
  if (withinMatch) {
    const wordMap: Record<string, number> = { one: 1, two: 2, three: 3, four: 4 };
    const count = wordMap[withinMatch[1]] ?? parseInt(withinMatch[1], 10);
    const mult = withinMatch[2].startsWith('week') ? 7 : 1;
    return addDaysToIso(baseDate, count * mult);
  }

  // "by end of month" / "by the end of the month"
  if (/\bby\s+(?:the\s+)?end\s+of\s+(?:the\s+)?month\b/.test(lower)) {
    const lastDay = new Date(Date.UTC(y, m, 0));
    return formatIsoDate(
      lastDay.getUTCFullYear(),
      lastDay.getUTCMonth() + 1,
      lastDay.getUTCDate()
    );
  }

  // "by end of week"
  if (/\bby\s+(?:the\s+)?end\s+of\s+(?:the\s+)?week\b/.test(lower)) {
    const dayOfWeek = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    const diff = dayOfWeek <= 5 ? 5 - dayOfWeek : 5 + (7 - dayOfWeek);
    return addDaysToIso(baseDate, diff);
  }

  // "by tomorrow"
  if (/\bby\s+tomorrow\b/.test(lower)) {
    return addDaysToIso(baseDate, 1);
  }

  // "by 20 November" or "by 4 Dec"
  const dayMonthMatch = lower.match(
    /\b(?:by|before|on)\s+(\d{1,2})(?:st|nd|rd|th)?\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\b/
  );
  if (dayMonthMatch) {
    const dayNum = parseInt(dayMonthMatch[1], 10);
    const monthNum = MONTHS[dayMonthMatch[2]];
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      let targetYear = y;
      // Handle Dec->Jan year rollover if message is late in year and target month is Jan/Feb
      if (m >= 11 && monthNum <= 2) {
        targetYear = y + 1;
      } else if (m <= 2 && monthNum >= 11) {
        targetYear = y - 1;
      }
      return formatIsoDate(targetYear, monthNum, dayNum);
    }
  }

  // "by November 20"
  const monthDayMatch = lower.match(
    /\b(?:by|before|on)\s+(january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b/
  );
  if (monthDayMatch) {
    const monthNum = MONTHS[monthDayMatch[1]];
    const dayNum = parseInt(monthDayMatch[2], 10);
    if (monthNum && dayNum >= 1 && dayNum <= 31) {
      let targetYear = y;
      if (m >= 11 && monthNum <= 2) targetYear = y + 1;
      return formatIsoDate(targetYear, monthNum, dayNum);
    }
  }

  // "by Friday" / "by Monday"
  const weekdayMatch = lower.match(
    /\bby\s+(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/
  );
  if (weekdayMatch) {
    const targetDow = WEEKDAYS[weekdayMatch[1]];
    const currentDow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
    let delta = targetDow - currentDow;
    if (delta <= 0) delta += 7;
    return addDaysToIso(baseDate, delta);
  }

  return null;
}

export function isNonPromiseSentence(sentence: string): boolean {
  const trimmed = sentence.trim();
  if (!trimmed) return true;
  if (trimmed.endsWith('?')) return true;

  const lower = trimmed.toLowerCase();
  // Requests starting with could/can/would/please
  if (/^(?:could|can|would|please)\b/.test(lower)) return true;
  // Also catch requests after a brief greeting like "Alex, could you..."
  if (/^[a-z\s]{1,25},\s*(?:could|can|would|please)\b/.test(lower)) return true;
  // Conditionals containing if or unless
  if (/\b(?:if|unless)\b/.test(lower)) return true;
  // Negations
  if (/\b(?:won't|will not|cannot|can't|not going to|unable to|decline to)\b/.test(lower)) {
    return true;
  }
  return false;
}

interface RawSentenceCandidate {
  speakerName: string;
  speakerEmail: string;
  sentence: string;
}

function splitRecordIntoSpeakerSentences(
  record: MailRecord,
  peopleByName: Map<string, Person>
): RawSentenceCandidate[] {
  const results: RawSentenceCandidate[] = [];
  const lines = record.body.split(/\r?\n/);

  for (const rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    let speakerName = record.fromName;
    let speakerEmail = record.fromEmail;

    // Meeting note format: "Name: text..."
    const prefixMatch = line.match(/^([A-Z][a-zA-Z'-]+(?:\s+[A-Z][a-zA-Z'-]+){0,2}):\s+(.+)$/);
    if (prefixMatch) {
      speakerName = prefixMatch[1].trim();
      const matchedPerson = peopleByName.get(speakerName.toLowerCase());
      if (matchedPerson) {
        speakerEmail = matchedPerson.email;
      } else if (speakerName.toLowerCase() !== record.fromName.toLowerCase()) {
        speakerEmail = '';
      }
      line = prefixMatch[2].trim();
    }

    // Split line into sentences
    const sentences = line.match(/[^.!?]+[.!?]?/g) ?? [line];
    for (const s of sentences) {
      const cleaned = s.trim();
      if (cleaned.length > 8) {
        results.push({
          speakerName,
          speakerEmail,
          sentence: cleaned,
        });
      }
    }
  }

  return results;
}

export function extractPromisesFromRecords(
  records: MailRecord[],
  people: Person[],
  settings: AppSettings,
  referenceDateIso: string,
  localDoneIds: Set<string> = new Set()
): ExtractedPromise[] {
  const peopleByEmail = new Map<string, Person>();
  const peopleByName = new Map<string, Person>();
  for (const p of people) {
    peopleByEmail.set(p.email.toLowerCase(), p);
    peopleByName.set(p.name.toLowerCase(), p);
  }

  const sortedRecords = [...records].sort((a, b) => a.dateIso.localeCompare(b.dateIso));
  const verbPattern = COMMITMENT_VERBS.join('|');
  const firstPersonRegex = new RegExp(
    `\\b(?:I will|I'll|we will|we'll|I am going to|I'm going to|we are going to|we're going to)\\b`,
    'i'
  );
  const namedPersonRegex = new RegExp(
    `^([A-Z][a-zA-Z'-]+(?:\\s+[A-Z][a-zA-Z'-]+){0,2})\\s+(?:will|to)\\s+(?:${verbPattern})\\b`
  );

  const rawPromises: ExtractedPromise[] = [];

  for (const rec of sortedRecords) {
    const candidates = splitRecordIntoSpeakerSentences(rec, peopleByName);

    for (let idx = 0; idx < candidates.length; idx++) {
      const { speakerName, speakerEmail, sentence } = candidates[idx];
      if (isNonPromiseSentence(sentence)) continue;

      let matchedOwnerName = speakerName;
      let matchedOwnerEmail = speakerEmail;
      let isPromise = false;

      if (firstPersonRegex.test(sentence)) {
        isPromise = true;
      } else {
        // Also check after short salutation e.g. "Ahead of tomorrow, Henrik Solberg will confirm..."
        const normalizedForNamed = sentence.replace(/^[A-Za-z0-9\s']+,\s+/, '');
        const namedMatch =
          sentence.match(namedPersonRegex) ?? normalizedForNamed.match(namedPersonRegex);
        if (namedMatch) {
          isPromise = true;
          const namedEntity = namedMatch[1].trim();
          const known = peopleByName.get(namedEntity.toLowerCase());
          if (known) {
            matchedOwnerName = known.name;
            matchedOwnerEmail = known.email;
          } else {
            // Could be an organisation name like "EuroScreen" -> fall back to speaker if same org
            matchedOwnerName = speakerName || namedEntity;
            matchedOwnerEmail = speakerEmail;
          }
        }
      }

      if (!isPromise) continue;

      const side: PromiseSide = isSideMySide(
        matchedOwnerEmail,
        matchedOwnerName,
        settings,
        peopleByEmail
      )
        ? 'my_side'
        : 'them';

      const dueDateIso = resolveDueDateFromPhrase(sentence, rec.dateIso);
      const id = `prom-${rec.id}-${idx}`;

      rawPromises.push({
        id,
        side,
        ownerName: matchedOwnerName,
        ownerEmail: matchedOwnerEmail,
        quote: sentence,
        dueDateIso,
        status: 'OPEN',
        overdueDays: 0,
        isLate: false,
        sourceRecordId: rec.id,
        sourceCitationLabel: `${rec.subject} (${extractDateOnly(rec.dateIso)})`,
        sourceDateIso: extractDateOnly(rec.dateIso),
        mergedSourceIds: [rec.id],
      });
    }
  }

  // Merge restated promises from the same side
  const merged: ExtractedPromise[] = [];
  for (const p of rawPromises) {
    const pKeywords = extractKeywords(p.quote);
    const existing = merged.find((m) => {
      if (m.side !== p.side) return false;
      const mKeywords = extractKeywords(m.quote);
      const overlap = pKeywords.filter((k) => mKeywords.includes(k));
      const unionSize = new Set([...pKeywords, ...mKeywords]).size;
      const jaccard = unionSize > 0 ? overlap.length / unionSize : 0;
      return overlap.length >= 3 || jaccard >= 0.45;
    });

    if (existing) {
      // Keep latest quoted restatement and updated due date if present, retaining all source citations
      existing.quote = p.quote;
      if (p.dueDateIso) existing.dueDateIso = p.dueDateIso;
      existing.sourceRecordId = p.sourceRecordId;
      existing.sourceCitationLabel = p.sourceCitationLabel;
      existing.sourceDateIso = p.sourceDateIso;
      if (!existing.mergedSourceIds.includes(p.sourceRecordId)) {
        existing.mergedSourceIds.push(p.sourceRecordId);
      }
    } else {
      merged.push({ ...p });
    }
  }

  // Close promises using later messages from the same side or local user marks
  const refDate = extractDateOnly(referenceDateIso);

  for (const promise of merged) {
    const promiseKeywords = extractKeywords(promise.quote);

    const closingRecord = sortedRecords.find((rec) => {
      const recDate = extractDateOnly(rec.dateIso);
      if (recDate <= promise.sourceDateIso) return false;
      const recSide: PromiseSide = isSideMySide(
        rec.fromEmail,
        rec.fromName,
        settings,
        peopleByEmail
      )
        ? 'my_side'
        : 'them';
      if (recSide !== promise.side) return false;

      const lowerBody = `${rec.subject} ${rec.body}`.toLowerCase();
      const hasCompletionPhrase = COMPLETION_PHRASES.some((ph) => lowerBody.includes(ph));
      if (!hasCompletionPhrase) return false;

      const recKeywords = extractKeywords(`${rec.subject} ${rec.body}`);
      const shared = promiseKeywords.filter((k) => recKeywords.includes(k));
      return shared.length >= 2;
    });

    if (closingRecord) {
      const closedDate = extractDateOnly(closingRecord.dateIso);
      promise.status = 'DONE';
      promise.closedByRecordId = closingRecord.id;
      promise.closedDateIso = closedDate;
      promise.isLate = Boolean(promise.dueDateIso && closedDate > promise.dueDateIso);
    } else if (localDoneIds.has(promise.id)) {
      promise.status = 'DONE';
      promise.closedDateIso = refDate;
      promise.isLate = Boolean(promise.dueDateIso && refDate > promise.dueDateIso);
    } else if (promise.dueDateIso && refDate > promise.dueDateIso) {
      promise.status = 'OVERDUE';
      promise.overdueDays = diffDaysIso(refDate, promise.dueDateIso);
    } else {
      promise.status = 'OPEN';
      promise.overdueDays = 0;
    }
  }

  return merged;
}

export function classifyNewRecordFlags(
  record: MailRecord,
  extractedPromises: ExtractedPromise[]
): UpdateFlag[] {
  const flags: UpdateFlag[] = [];
  const text = `${record.subject} ${record.body}`.toLowerCase();

  if (/\b(?:delay|delayed|slippage|pushed back|postponed|behind schedule)\b/.test(text)) {
    flags.push('Delay');
  }
  if (
    /\b(?:concern|concerned|worried|escalate|pause|still waiting|reduce|urgent|risk|dispute|strike)\b/.test(
      text
    )
  ) {
    flags.push('Important');
  }
  if (extractedPromises.some((p) => p.mergedSourceIds.includes(record.id))) {
    flags.push('New promise');
  }
  if (flags.length === 0 || /\b(?:updated|revised|draft|v\d+|pack|schedule)\b/.test(text)) {
    flags.push('Update');
  }
  return Array.from(new Set(flags));
}

export function buildMeetingBrief(params: {
  meeting: Meeting;
  allMeetings: Meeting[];
  records: MailRecord[];
  people: Person[];
  settings: AppSettings;
  captures: PostMeetingCapture[];
  localDoneIds: Set<string>;
  referenceNowIso: string;
}): MeetingBrief {
  const {
    meeting,
    allMeetings,
    records,
    people,
    settings,
    captures,
    localDoneIds,
    referenceNowIso,
  } = params;

  const peopleByEmail = new Map<string, Person>();
  for (const p of people) {
    peopleByEmail.set(p.email.toLowerCase(), p);
  }

  const refDateOnly = extractDateOnly(referenceNowIso);
  const cutoffDate = subtractMonthsIso(refDateOnly, settings.lookbackMonths);
  const meetingDateOnly = extractDateOnly(meeting.startIso);
  const attendeeSet = new Set(meeting.attendeeEmails.map((e) => e.toLowerCase()));
  const externalAttendeeSet = new Set(
    meeting.attendeeEmails
      .map((e) => e.toLowerCase())
      .filter((e) => !isSideMySide(e, peopleByEmail.get(e)?.name ?? '', settings, peopleByEmail))
  );

  // Filter records to those within lookback window and relevant to this meeting's attendees
  // Match if at least one non-executive attendee (or external attendee when meeting has externals) participates
  const relevantRecords = records
    .filter((rec) => {
      const recDate = extractDateOnly(rec.dateIso);
      if (recDate < cutoffDate || recDate > meetingDateOnly) return false;
      const participants = [
        rec.fromEmail.toLowerCase(),
        ...rec.toEmails.map((e) => e.toLowerCase()),
      ];
      if (externalAttendeeSet.size > 0) {
        return participants.some((p) => externalAttendeeSet.has(p));
      }
      // Internal-only meeting: match non-CEO internal attendees or >=2 overlapping attendees
      const overlap = participants.filter((p) => attendeeSet.has(p));
      return overlap.length >= 2 || (rec.meetingIdHint && rec.meetingIdHint === meeting.id);
    })
    .sort((a, b) => b.dateIso.localeCompare(a.dateIso));

  const importance = evaluateMeetingImportance(meeting, settings, peopleByEmail);
  const { readyByIso, readyByDisplay } = computeBriefReadyTime(
    meeting.startIso,
    settings.briefLeadTimeMinutes
  );
  const isReadyNow = referenceNowIso >= readyByIso;

  // Attendee profiles + history check across ALL lookback records
  const attendees: AttendeeProfile[] = meeting.attendeeEmails.map((email) => {
    const lower = email.toLowerCase();
    const known = peopleByEmail.get(lower);
    const side: PromiseSide = isSideMySide(email, known?.name ?? '', settings, peopleByEmail)
      ? 'my_side'
      : 'them';
    const hasHistory = records.some((rec) => {
      const recDate = extractDateOnly(rec.dateIso);
      if (recDate < cutoffDate) return false;
      return (
        rec.fromEmail.toLowerCase() === lower ||
        rec.toEmails.some((t) => t.toLowerCase() === lower)
      );
    });

    if (known) {
      return { ...known, side, hasHistory };
    }
    const inferredName = lower.split('@')[0].replace(/[._]/g, ' ');
    return {
      id: `ext-${lower}`,
      name: inferredName.replace(/\b\w/g, (c) => c.toUpperCase()),
      email: lower,
      title: 'External Participant',
      organisation: lower.split('@')[1] ?? 'External',
      orgType: 'Distribution Partners',
      seniority: 3,
      isInternal: side === 'my_side',
      side,
      hasHistory,
    };
  });

  // Check for saved post-meeting captures from an earlier meeting with overlapping group
  const matchingCaptures = captures
    .filter((cap) => {
      if (cap.meetingId === meeting.id) return false;
      if (cap.meetingDateIso > meetingDateOnly) return false;
      const capExternals = cap.attendeeEmails
        .map((e) => e.toLowerCase())
        .filter(
          (e) => !isSideMySide(e, peopleByEmail.get(e)?.name ?? '', settings, peopleByEmail)
        );
      if (externalAttendeeSet.size > 0 && capExternals.length > 0) {
        return capExternals.some((e) => externalAttendeeSet.has(e));
      }
      const overlap = cap.attendeeEmails.filter((e) => attendeeSet.has(e.toLowerCase()));
      return overlap.length >= 2;
    })
    .sort((a, b) => b.savedAtIso.localeCompare(a.savedAtIso));

  const latestCapture = matchingCaptures[0];

  // Find previous meeting note (explicit hint or most recent meeting_note in relevantRecords)
  const previousNote =
    (meeting.previousMeetingNoteId
      ? relevantRecords.find((r) => r.id === meeting.previousMeetingNoteId)
      : undefined) ?? relevantRecords.find((r) => r.kind === 'meeting_note');

  let lastMetDateIso: string | null = null;
  if (latestCapture && (!previousNote || latestCapture.meetingDateIso >= previousNote.dateIso)) {
    lastMetDateIso = latestCapture.meetingDateIso;
  } else if (previousNote) {
    lastMetDateIso = extractDateOnly(previousNote.dateIso);
  } else if (relevantRecords.length > 0) {
    // Fallback to earliest/previous exchange before today if no explicit meeting note
    const prior = relevantRecords.find((r) => extractDateOnly(r.dateIso) < meetingDateOnly);
    lastMetDateIso = prior ? extractDateOnly(prior.dateIso) : null;
  }

  const discussedLastTime: MeetingBrief['discussedLastTime'] = [];
  if (latestCapture && latestCapture.decisions.length > 0) {
    for (const dec of latestCapture.decisions) {
      discussedLastTime.push({
        text: dec,
        recordId: null,
        citationLabel: 'Your post-meeting capture',
        dateIso: latestCapture.meetingDateIso,
        isPostMeetingCapture: true,
      });
    }
  }
  if (previousNote) {
    const firstSummaryLine = previousNote.body.split(/\r?\n/)[0]?.trim();
    if (firstSummaryLine) {
      discussedLastTime.push({
        text: firstSummaryLine,
        recordId: previousNote.id,
        citationLabel: `${previousNote.subject} (${extractDateOnly(previousNote.dateIso)})`,
        dateIso: extractDateOnly(previousNote.dateIso),
      });
    }
  }

  // Extract deterministic promises from relevantRecords
  const allExtractedPromises = extractPromisesFromRecords(
    relevantRecords,
    people,
    settings,
    referenceNowIso,
    localDoneIds
  );

  // Merge in next steps from latest post-meeting capture as promises cited to "Your post-meeting capture"
  const capturePromises: ExtractedPromise[] = (latestCapture?.nextSteps ?? []).map((step) => {
    const side: PromiseSide = isSideMySide(
      step.ownerEmail,
      step.ownerName,
      settings,
      peopleByEmail
    )
      ? 'my_side'
      : 'them';
    const isDone = localDoneIds.has(`cap-${step.id}`);
    const isOverdue = !isDone && Boolean(step.dueDateIso && refDateOnly > step.dueDateIso);
    return {
      id: `cap-${step.id}`,
      side,
      ownerName: step.ownerName,
      ownerEmail: step.ownerEmail,
      quote: step.what,
      dueDateIso: step.dueDateIso || null,
      status: isDone ? 'DONE' : isOverdue ? 'OVERDUE' : 'OPEN',
      overdueDays: isOverdue && step.dueDateIso ? diffDaysIso(refDateOnly, step.dueDateIso) : 0,
      isLate: isDone && Boolean(step.dueDateIso && refDateOnly > step.dueDateIso),
      sourceRecordId: '',
      sourceCitationLabel: 'Your post-meeting capture',
      sourceDateIso: latestCapture.meetingDateIso,
      mergedSourceIds: [],
      isFromPostMeetingCapture: true,
    };
  });

  const combinedPromises = [...capturePromises, ...allExtractedPromises];
  const visiblePromises =
    settings.briefLength === 'detailed'
      ? combinedPromises
      : combinedPromises.filter((p) => p.status !== 'DONE');

  const hiddenCompletedCount =
    settings.briefLength === 'standard'
      ? combinedPromises.filter((p) => p.status === 'DONE').length
      : 0;

  const whatIOwe = visiblePromises.filter((p) => p.side === 'my_side');
  const whatTheyOwe = visiblePromises.filter((p) => p.side === 'them');

  // New since last met: records strictly after lastMetDateIso (or after previousNote date)
  const baselineDate = previousNote
    ? extractDateOnly(previousNote.dateIso)
    : lastMetDateIso;

  const newSinceLastMet: NewSinceLastMetItem[] = baselineDate
    ? relevantRecords
        .filter((r) => extractDateOnly(r.dateIso) > baselineDate)
        .map((r) => ({
          record: r,
          flags: classifyNewRecordFlags(r, allExtractedPromises),
          excerpt: r.body.split(/\r?\n/)[0]?.slice(0, 220) ?? r.subject,
        }))
    : [];

  // Agenda coverage
  const agendaCoverage: AgendaCoverageItem[] = meeting.agendaTopics.map((topic) => {
    const topicKeywords = extractKeywords(topic);
    const matches: AgendaCoverageItem['matches'] = [];

    for (const rec of relevantRecords) {
      const recText = `${rec.subject} ${rec.body}`.toLowerCase();
      const matchedCount = topicKeywords.filter((kw) => recText.includes(kw)).length;
      if (matchedCount >= 2 || (topicKeywords.length <= 2 && matchedCount >= 1)) {
        const lines = rec.body.split(/\r?\n/);
        const bestLine =
          lines.find((l) => topicKeywords.some((kw) => l.toLowerCase().includes(kw))) ??
          rec.subject;
        matches.push({
          recordId: rec.id,
          dateIso: extractDateOnly(rec.dateIso),
          subject: rec.subject,
          quote: bestLine.trim().slice(0, 240),
        });
      }
    }

    return {
      topic,
      confirmed: matches.length > 0,
      matches: matches.slice(0, 3),
    };
  });

  // Collect "Not confirmed in your records" items
  const notConfirmedItems: string[] = [];
  for (const att of attendees) {
    if (!att.hasHistory) {
      notConfirmedItems.push(
        `No prior records found for attendee ${att.name} (${att.organisation}) in the ${settings.lookbackMonths}-month look-back window.`
      );
    }
  }
  for (const cov of agendaCoverage) {
    if (!cov.confirmed) {
      notConfirmedItems.push(`Agenda topic "${cov.topic}": Not confirmed in your records.`);
    }
  }
  for (const prom of [...whatIOwe, ...whatTheyOwe]) {
    if (!prom.dueDateIso) {
      notConfirmedItems.push(
        `Due date for commitment by ${prom.ownerName} ("${prom.quote.slice(0, 80)}..."): Not confirmed in your records.`
      );
    }
  }
  if (discussedLastTime.length === 0) {
    notConfirmedItems.push('Previous meeting summary: Not confirmed in your records.');
  }

  // Build structured summary lines (safe, non-raw-email lines for optional Gemini opener)
  const overdueCount = [...whatIOwe, ...whatTheyOwe].filter(
    (p) => p.status === 'OVERDUE'
  ).length;
  const openCount = [...whatIOwe, ...whatTheyOwe].filter((p) => p.status === 'OPEN').length;
  const externalNames = attendees
    .filter((a) => a.side === 'them')
    .map((a) => `${a.name} (${a.organisation})`);

  const summaryLines: string[] = [
    `Meeting: ${meeting.title} on ${meetingDateOnly} at ${meeting.startIso.slice(11, 16)}.`,
    `External participants: ${externalNames.length > 0 ? externalNames.join(', ') : 'None (internal meeting)'}.`,
    `Last met: ${lastMetDateIso ?? 'Not confirmed in your records'}.`,
    `Open commitments: ${openCount} open, ${overdueCount} overdue (${whatIOwe.length} owed by my side, ${whatTheyOwe.length} owed by them).`,
    `New developments since last met: ${newSinceLastMet.length} record(s).`,
    ...agendaCoverage.map((a) =>
      a.confirmed
        ? `Agenda topic "${a.topic}": confirmed in records (${a.matches.length} reference${a.matches.length === 1 ? '' : 's'}).`
        : `Agenda topic "${a.topic}": Not confirmed in your records.`
    ),
  ];

  // Keep reference to allMeetings unused warning away if needed for future extensions
  void allMeetings;

  return {
    meeting,
    readyByIso,
    readyByDisplay,
    isReadyNow,
    importance,
    attendees,
    lastMetDateIso,
    discussedLastTime,
    whatIOwe,
    whatTheyOwe,
    hiddenCompletedCount,
    newSinceLastMet,
    agendaCoverage,
    notConfirmedItems,
    sourceRecords: relevantRecords,
    summaryLines,
  };
}

export function findNextMeetingWithSameGroup(
  currentMeeting: Meeting,
  allMeetings: Meeting[],
  people: Person[],
  settings: AppSettings
): Meeting | null {
  const peopleByEmail = new Map(people.map((p) => [p.email.toLowerCase(), p]));
  const currentSet = new Set(currentMeeting.attendeeEmails.map((e) => e.toLowerCase()));
  const currentExternals = new Set(
    currentMeeting.attendeeEmails
      .map((e) => e.toLowerCase())
      .filter((e) => !isSideMySide(e, peopleByEmail.get(e)?.name ?? '', settings, peopleByEmail))
  );

  const candidates = allMeetings
    .filter((m) => m.id !== currentMeeting.id && m.startIso > currentMeeting.startIso)
    .sort((a, b) => a.startIso.localeCompare(b.startIso));

  let bestMatch: Meeting | null = null;
  let bestScore = 0;

  for (const m of candidates) {
    const mSet = new Set(m.attendeeEmails.map((e) => e.toLowerCase()));
    const mExternals = new Set(
      m.attendeeEmails
        .map((e) => e.toLowerCase())
        .filter((e) => !isSideMySide(e, peopleByEmail.get(e)?.name ?? '', settings, peopleByEmail))
    );

    if (currentExternals.size > 0) {
      if (mExternals.size === 0) continue;
      const extOverlap = Array.from(mExternals).filter((e) => currentExternals.has(e)).length;
      if (extOverlap === 0) continue;
      const extUnion = new Set([...currentExternals, ...mExternals]).size;
      const jaccard = extOverlap / extUnion;
      if (jaccard > bestScore) {
        bestScore = jaccard;
        bestMatch = m;
      }
    } else {
      if (mExternals.size > 0) continue;
      const intOverlap = Array.from(mSet).filter((e) => currentSet.has(e)).length;
      if (intOverlap < 2) continue;
      const intUnion = new Set([...currentSet, ...mSet]).size;
      const jaccard = intOverlap / intUnion;
      if (jaccard > bestScore) {
        bestScore = jaccard;
        bestMatch = m;
      }
    }
  }

  return bestMatch;
}

export function formatBriefAsMarkdown(brief: MeetingBrief, sourceBanner: string): string {
  const lines: string[] = [
    `# Executive Brief: ${brief.meeting.title}`,
    `- Status: ${sourceBanner} | Private to this browser`,
    `- Time: ${extractDateOnly(brief.meeting.startIso)} ${brief.meeting.startIso.slice(11, 16)} - ${brief.meeting.endIso.slice(11, 16)}`,
    `- Brief Ready By: ${brief.readyByDisplay} (${brief.isReadyNow ? 'Ready now' : 'Scheduled'})`,
    `- Location: ${brief.meeting.location}`,
    `- Importance: ${brief.importance.isImportant ? 'Important' : 'Standard'} (${brief.importance.score} pts — ${brief.importance.reasons.join('; ')})`,
    '',
    '## Who You Are Meeting',
    ...brief.attendees.map(
      (a) =>
        `- **${a.name}** — ${a.title}, ${a.organisation} (Seniority ${a.seniority}/5)${a.hasHistory ? '' : ' — *Not confirmed in your records*'}`
    ),
    '',
    '## What Was Discussed Last Time',
    ...(brief.discussedLastTime.length > 0
      ? brief.discussedLastTime.map(
          (d) => `- ${d.text} [${d.citationLabel}]`
        )
      : ['- Not confirmed in your records.']),
    '',
    '## What I Owe',
    ...(brief.whatIOwe.length > 0
      ? brief.whatIOwe.map(
          (p) =>
            `- [${p.status}${p.status === 'OVERDUE' ? ` ${p.overdueDays} days` : ''}] **${p.ownerName}**: "${p.quote}" (Due: ${p.dueDateIso ?? 'Not confirmed in your records'} · Source: ${p.sourceCitationLabel})`
        )
      : ['- No items in current view.']),
    '',
    '## What They Owe',
    ...(brief.whatTheyOwe.length > 0
      ? brief.whatTheyOwe.map(
          (p) =>
            `- [${p.status}${p.status === 'OVERDUE' ? ` ${p.overdueDays} days` : ''}] **${p.ownerName}**: "${p.quote}" (Due: ${p.dueDateIso ?? 'Not confirmed in your records'} · Source: ${p.sourceCitationLabel})`
        )
      : ['- No items in current view.']),
    '',
    '## New Since You Last Met',
    ...(brief.newSinceLastMet.length > 0
      ? brief.newSinceLastMet.map(
          (n) =>
            `- [${n.flags.join(', ')}] ${extractDateOnly(n.record.dateIso)} — **${n.record.subject}** (${n.record.fromName}): "${n.excerpt}"`
        )
      : ['- No new records since last meeting.']),
    '',
    '## Agenda Topics & Records Confirmation',
    ...brief.agendaCoverage.map((a) =>
      a.confirmed
        ? `- **${a.topic}**: Confirmed (${a.matches.map((m) => `${m.subject} [${m.dateIso}]`).join('; ')})`
        : `- **${a.topic}**: Not confirmed in your records`
    ),
    '',
    '## Not Confirmed In Your Records',
    ...(brief.notConfirmedItems.length > 0
      ? brief.notConfirmedItems.map((item) => `- ${item}`)
      : ['- All attendees, agenda topics, and due dates confirmed in records.']),
    '',
    '## Source List',
    ...brief.sourceRecords.map(
      (s) =>
        `- ${extractDateOnly(s.dateIso)} | ${s.kind} | ${s.subject} | From: ${s.fromName} <${s.fromEmail}> [${s.originLabel}]`
    ),
  ];
  return lines.join('\n');
}

export function formatBriefAsPlainText(brief: MeetingBrief, sourceBanner: string): string {
  return formatBriefAsMarkdown(brief, sourceBanner)
    .replace(/^#+\s*/gm, '')
    .replace(/\*\*/g, '')
    .replace(/\*/g, '');
}
