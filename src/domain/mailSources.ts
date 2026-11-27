import type { MailFetchResult, MailRecord, MailSource } from './types';
import { subtractMonthsIso, extractDateOnly } from './briefEngine';

export class DemoMailSource implements MailSource {
  readonly type = 'demo' as const;
  readonly label = 'Demonstration data (SIMULATED - synthetic data)';
  private readonly records: MailRecord[];

  constructor(records: MailRecord[]) {
    this.records = records;
  }

  async fetchMessages(
    attendeeEmails: string[],
    lookbackMonths: number,
    referenceDateIso: string
  ): Promise<MailFetchResult> {
    const emailSet = new Set(attendeeEmails.map((e) => e.toLowerCase()));
    const cutoff = subtractMonthsIso(extractDateOnly(referenceDateIso), lookbackMonths);

    const filtered = this.records.filter((r) => {
      const d = extractDateOnly(r.dateIso);
      if (d < cutoff) return false;
      if (emailSet.size === 0) return true;
      return (
        emailSet.has(r.fromEmail.toLowerCase()) ||
        r.toEmails.some((t) => emailSet.has(t.toLowerCase()))
      );
    });

    return {
      source: 'demo',
      records: filtered,
    };
  }
}

export class GmailReadOnlyMailSource implements MailSource {
  readonly type = 'gmail' as const;
  readonly label = 'Existing Gmail connection (read-only)';

  async fetchMessages(
    attendeeEmails: string[],
    lookbackMonths: number,
    referenceDateIso: string
  ): Promise<MailFetchResult> {
    try {
      const response = await fetch('/api/gmail/fetch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attendeeEmails,
          lookbackMonths,
          referenceDateIso,
        }),
      });

      const payload = (await response.json()) as {
        available?: boolean;
        messages?: MailRecord[];
        message?: string;
        error?: string;
      };

      if (!response.ok || payload.available === false) {
        return {
          source: 'gmail',
          records: [],
          error:
            payload.message ||
            payload.error ||
            'No Gmail connection is available in this environment. Use the paste or file option, or ask your administrator to enable one.',
        };
      }

      const records = payload.messages ?? [];
      if (records.length === 0) {
        return {
          source: 'gmail',
          records: [],
          warning: `Gmail connection succeeded, but no messages were found for the briefed attendees within the ${lookbackMonths}-month look-back window.`,
        };
      }

      return {
        source: 'gmail',
        records,
      };
    } catch {
      return {
        source: 'gmail',
        records: [],
        error:
          'Unable to reach the server to check the Gmail connection. Staying on demonstration data.',
      };
    }
  }
}

export class ImportedMailSource implements MailSource {
  readonly type = 'import' as const;
  readonly label = 'Paste or file import (added by you)';
  private readonly importedRecords: MailRecord[];

  constructor(importedRecords: MailRecord[]) {
    this.importedRecords = importedRecords;
  }

  async fetchMessages(
    attendeeEmails: string[],
    lookbackMonths: number,
    referenceDateIso: string
  ): Promise<MailFetchResult> {
    const emailSet = new Set(attendeeEmails.map((e) => e.toLowerCase()));
    const cutoff = subtractMonthsIso(extractDateOnly(referenceDateIso), lookbackMonths);

    const filtered = this.importedRecords.filter((r) => {
      const d = extractDateOnly(r.dateIso);
      if (d < cutoff) return false;
      if (emailSet.size === 0) return true;
      return (
        emailSet.has(r.fromEmail.toLowerCase()) ||
        r.toEmails.some((t) => emailSet.has(t.toLowerCase()))
      );
    });

    return {
      source: 'import',
      records: filtered,
    };
  }
}
