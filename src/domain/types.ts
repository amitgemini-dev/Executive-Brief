export type OrgType =
  | 'Internal Executive'
  | 'Board & Investors'
  | 'Union & Editorial Leaders'
  | 'Advertisers & Agencies'
  | 'Distribution Partners'
  | 'Regulator';

export interface Person {
  id: string;
  name: string;
  email: string;
  title: string;
  organisation: string;
  orgType: OrgType;
  seniority: 1 | 2 | 3 | 4 | 5;
  isInternal: boolean;
}

export type RecordKind = 'email' | 'meeting_note' | 'document';
export type RecordOrigin = 'demo' | 'gmail' | 'user_import';

export interface MailRecord {
  id: string;
  kind: RecordKind;
  origin: RecordOrigin;
  originLabel: string;
  dateIso: string; // YYYY-MM-DD or full ISO
  fromName: string;
  fromEmail: string;
  toEmails: string[];
  subject: string;
  body: string; // truncated to 4000 chars for external sources
  meetingIdHint?: string;
}

export interface Meeting {
  id: string;
  title: string;
  startIso: string; // YYYY-MM-DDTHH:mm:ss
  endIso: string;
  location: string;
  attendeeEmails: string[];
  agendaTopics: string[];
  isUserAdded?: boolean;
  previousMeetingNoteId?: string;
}

export type MailSourceType = 'demo' | 'gmail' | 'import';

export interface MailFetchResult {
  source: MailSourceType;
  records: MailRecord[];
  error?: string;
  warning?: string;
}

export interface MailSource {
  readonly type: MailSourceType;
  readonly label: string;
  fetchMessages(
    attendeeEmails: string[],
    lookbackMonths: number,
    referenceDateIso: string
  ): Promise<MailFetchResult>;
}

export interface ImportanceRuleSettings {
  externalAttendeeScore: number;
  keywordScore: number;
  keywords: string[];
  seniority4Or5Score: number;
  largeGroupScore: number;
  largeGroupThreshold: number;
  importantThreshold: number;
}

export interface AppSettings {
  executiveName: string;
  executiveTitle: string;
  executiveOrganisation: string;
  executiveEmailDomain: string;
  importanceRule: ImportanceRuleSettings;
  briefLeadTimeMinutes: number; // 0 to 480, default 60
  lookbackMonths: number; // 1 to 12, default 6
  briefLength: 'standard' | 'detailed';
  enableAiOpener: boolean;
}

export interface NextStepCapture {
  id: string;
  what: string;
  ownerName: string;
  ownerEmail: string;
  dueDateIso: string;
}

export interface PostMeetingCapture {
  id: string;
  meetingId: string;
  meetingTitle: string;
  meetingDateIso: string;
  attendeeEmails: string[];
  decisions: string[];
  nextSteps: NextStepCapture[];
  savedAtIso: string;
}

export type PromiseStatus = 'OPEN' | 'OVERDUE' | 'DONE';
export type PromiseSide = 'my_side' | 'them';

export interface ExtractedPromise {
  id: string;
  side: PromiseSide;
  ownerName: string;
  ownerEmail: string;
  quote: string;
  dueDateIso: string | null;
  status: PromiseStatus;
  overdueDays: number;
  isLate: boolean;
  sourceRecordId: string;
  sourceCitationLabel: string;
  sourceDateIso: string;
  mergedSourceIds: string[];
  closedByRecordId?: string;
  closedDateIso?: string;
  isFromPostMeetingCapture?: boolean;
}

export type UpdateFlag = 'Delay' | 'Important' | 'New promise' | 'Update';

export interface NewSinceLastMetItem {
  record: MailRecord;
  flags: UpdateFlag[];
  excerpt: string;
}

export interface AgendaCoverageItem {
  topic: string;
  confirmed: boolean;
  matches: Array<{
    recordId: string;
    dateIso: string;
    subject: string;
    quote: string;
  }>;
}

export interface ImportanceEvaluation {
  score: number;
  isImportant: boolean;
  reasons: string[];
}

export interface AttendeeProfile extends Person {
  side: PromiseSide;
  hasHistory: boolean;
}

export interface MeetingBrief {
  meeting: Meeting;
  readyByIso: string;
  readyByDisplay: string;
  isReadyNow: boolean;
  importance: ImportanceEvaluation;
  attendees: AttendeeProfile[];
  lastMetDateIso: string | null;
  discussedLastTime: Array<{
    text: string;
    recordId: string | null;
    citationLabel: string;
    dateIso: string;
    isPostMeetingCapture?: boolean;
  }>;
  whatIOwe: ExtractedPromise[];
  whatTheyOwe: ExtractedPromise[];
  hiddenCompletedCount: number;
  newSinceLastMet: NewSinceLastMetItem[];
  agendaCoverage: AgendaCoverageItem[];
  notConfirmedItems: string[];
  sourceRecords: MailRecord[];
  summaryLines: string[];
}
