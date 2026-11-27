import type { MailRecord } from './types';

export interface ParseResult {
  records: MailRecord[];
  error?: string;
}

const MAX_BODY_CHARS = 4000;

function normalizeDateString(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Already YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    const m = parseInt(isoMatch[2], 10);
    const d = parseInt(isoMatch[3], 10);
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 1990 && y <= 2100) {
      return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    }
    return null;
  }

  // Try JS Date parse (RFC 2822 / common dates)
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  const y = parsed.getUTCFullYear();
  const m = String(parsed.getUTCMonth() + 1).padStart(2, '0');
  const d = String(parsed.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseAddressList(raw: string): { name: string; email: string }[] {
  const parts = raw
    .split(/[,;]/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.map((p) => {
    const angle = p.match(/^(.+?)\s*<([^<>@\s]+@[^<>@\s]+)>$/);
    if (angle) {
      return {
        name: angle[1].replace(/^["']|["']$/g, '').trim(),
        email: angle[2].trim().toLowerCase(),
      };
    }
    const emailOnly = p.match(/([^\s<>]+@[^\s<>]+)/);
    if (emailOnly) {
      const email = emailOnly[1].toLowerCase();
      return {
        name: email.split('@')[0].replace(/[._]/g, ' '),
        email,
      };
    }
    return { name: p, email: '' };
  });
}

function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(cell);
        cell = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(cell);
        rows.push(row);
        row = [];
        cell = '';
      } else {
        cell += ch;
      }
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  return rows.filter((r) => r.some((c) => c.trim().length > 0));
}

export function parseCsvImport(csvText: string, fileName = 'import.csv'): ParseResult {
  const trimmed = csvText.trim();
  if (!trimmed) {
    return { records: [], error: `File "${fileName}" is empty.` };
  }

  const rows = parseCsvRows(trimmed);
  if (rows.length < 2) {
    return {
      records: [],
      error: `CSV "${fileName}" must contain a header row and at least one data row.`,
    };
  }

  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const required = ['date', 'from', 'to', 'subject', 'body'];
  for (const col of required) {
    if (!headers.includes(col)) {
      return {
        records: [],
        error: `CSV "${fileName}" is missing required column "${col}". Expected columns: date, from, to, subject, body.`,
      };
    }
  }

  const idxDate = headers.indexOf('date');
  const idxFrom = headers.indexOf('from');
  const idxTo = headers.indexOf('to');
  const idxSubject = headers.indexOf('subject');
  const idxBody = headers.indexOf('body');

  const records: MailRecord[] = [];
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    const rowNumber = i + 1;

    if (row.length < required.length) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" has too few columns (${row.length} found, expected at least 5).`,
      };
    }

    const rawDate = row[idxDate]?.trim() ?? '';
    const normDate = normalizeDateString(rawDate);
    if (!normDate) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: invalid or missing "date" value ("${rawDate || 'empty'}").`,
      };
    }

    const rawFrom = row[idxFrom]?.trim() ?? '';
    if (!rawFrom) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: missing "from" value.`,
      };
    }
    const parsedFrom = parseAddressList(rawFrom)[0];
    if (!parsedFrom?.email) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: "from" must include a valid email address ("${rawFrom}").`,
      };
    }

    const rawTo = row[idxTo]?.trim() ?? '';
    const parsedTo = parseAddressList(rawTo).filter((t) => Boolean(t.email));
    if (parsedTo.length === 0) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: "to" must include at least one valid email address.`,
      };
    }

    const subject = row[idxSubject]?.trim() ?? '';
    if (!subject) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: missing "subject".`,
      };
    }

    const body = (row[idxBody]?.trim() ?? '').slice(0, MAX_BODY_CHARS);
    if (!body) {
      return {
        records: [],
        error: `Row ${rowNumber} in "${fileName}" failed validation: missing "body".`,
      };
    }

    records.push({
      id: `imp-csv-${Date.now()}-${i}`,
      kind: 'email',
      origin: 'user_import',
      originLabel: 'added by you',
      dateIso: normDate,
      fromName: parsedFrom.name || parsedFrom.email,
      fromEmail: parsedFrom.email,
      toEmails: parsedTo.map((t) => t.email),
      subject,
      body,
    });
  }

  return { records };
}

export function parseEmlOrTextImport(
  rawText: string,
  sourceLabel = 'pasted text'
): ParseResult {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { records: [], error: `Input (${sourceLabel}) is empty.` };
  }

  // Support separating multiple messages by --- or standard EML blocks
  const blocks = trimmed
    .split(/\n-{3,}\n/)
    .map((b) => b.trim())
    .filter(Boolean);

  const records: MailRecord[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const block = blocks[i];
    const blockLabel = blocks.length > 1 ? `Message ${i + 1} in ${sourceLabel}` : sourceLabel;

    // Split headers from body at first blank line if headers are present
    const splitIdx = block.search(/\r?\n\r?\n/);
    const headerPart = splitIdx >= 0 ? block.slice(0, splitIdx) : '';
    const bodyPart = splitIdx >= 0 ? block.slice(splitIdx).trim() : block;

    const headerLines = headerPart.split(/\r?\n/);
    const headers: Record<string, string> = {};
    let lastHeaderKey = '';
    for (const line of headerLines) {
      const m = line.match(/^([A-Za-z-]+):\s*(.+)$/);
      if (m) {
        lastHeaderKey = m[1].toLowerCase();
        headers[lastHeaderKey] = m[2].trim();
      } else if (/^\s+/.test(line) && lastHeaderKey) {
        headers[lastHeaderKey] += ` ${line.trim()}`;
      }
    }

    const hasHeaders = Boolean(headers['from'] || headers['subject'] || headers['date']);
    if (!hasHeaders) {
      return {
        records: [],
        error: `${blockLabel} is missing email headers. Include Date:, From:, To:, and Subject: lines above a blank line and the message body.`,
      };
    }

    const normDate = normalizeDateString(headers['date'] ?? '');
    if (!normDate) {
      return {
        records: [],
        error: `${blockLabel} has a missing or invalid "Date:" header.`,
      };
    }

    const fromList = parseAddressList(headers['from'] ?? '');
    if (!fromList[0]?.email) {
      return {
        records: [],
        error: `${blockLabel} has a missing or invalid "From:" email address.`,
      };
    }

    const toList = parseAddressList(headers['to'] ?? '').filter((t) => Boolean(t.email));
    if (toList.length === 0) {
      return {
        records: [],
        error: `${blockLabel} has a missing or invalid "To:" email address.`,
      };
    }

    const subject = (headers['subject'] ?? '').trim();
    if (!subject) {
      return {
        records: [],
        error: `${blockLabel} is missing a "Subject:" header.`,
      };
    }

    const body = bodyPart.slice(0, MAX_BODY_CHARS);
    if (!body) {
      return {
        records: [],
        error: `${blockLabel} has an empty message body.`,
      };
    }

    records.push({
      id: `imp-txt-${Date.now()}-${i}`,
      kind: 'email',
      origin: 'user_import',
      originLabel: 'added by you',
      dateIso: normDate,
      fromName: fromList[0].name || fromList[0].email,
      fromEmail: fromList[0].email,
      toEmails: toList.map((t) => t.email),
      subject,
      body,
    });
  }

  return { records };
}
