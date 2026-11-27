import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MAX_BODY_CHARS = 4000;

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailPart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailPart[];
}

interface GmailMessageResponse {
  id: string;
  payload?: {
    headers?: GmailHeader[];
    mimeType?: string;
    body?: { data?: string };
    parts?: GmailPart[];
  };
}

function decodeBase64Url(data: string): string {
  const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
  return Buffer.from(normalized, 'base64').toString('utf-8');
}

function extractPlainTextFromPayload(payload?: GmailMessageResponse['payload']): string {
  if (!payload) return '';
  if (payload.mimeType === 'text/plain' && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  const stack: GmailPart[] = [...(payload.parts ?? [])];
  while (stack.length > 0) {
    const part = stack.shift();
    if (!part) continue;
    if (part.mimeType === 'text/plain' && part.body?.data) {
      return decodeBase64Url(part.body.data);
    }
    if (part.parts) {
      stack.push(...part.parts);
    }
  }
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data).replace(/<[^>]+>/g, ' ');
  }
  return '';
}

function parseAddressHeader(raw: string): { name: string; email: string }[] {
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((item) => {
      const m = item.match(/^(.+?)\s*<([^<>@\s]+@[^<>@\s]+)>$/);
      if (m) {
        return {
          name: m[1].replace(/^["']|["']$/g, '').trim(),
          email: m[2].trim().toLowerCase(),
        };
      }
      const em = item.match(/([^\s<>]+@[^\s<>]+)/);
      if (em) {
        return { name: em[1], email: em[1].toLowerCase() };
      }
      return { name: item, email: '' };
    })
    .filter((entry) => Boolean(entry.email));
}

function buildDeterministicOpenerFallback(
  meetingTitle: string,
  summaryLines: string[]
): string {
  const clean = summaryLines
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 6);
  const participantsLine =
    clean.find((l) => l.startsWith('External participants:')) ??
    'External participants: not confirmed.';
  const lastMetLine =
    clean.find((l) => l.startsWith('Last met:')) ?? 'Last met: not confirmed.';
  const commitmentsLine =
    clean.find((l) => l.startsWith('Open commitments:')) ??
    'Open commitments: not confirmed.';
  const updatesLine =
    clean.find((l) => l.startsWith('New developments')) ??
    'New developments since last met: none recorded.';

  const unconfirmed = clean
    .filter((l) => l.toLowerCase().includes('not confirmed'))
    .slice(0, 2);

  const sentences = [
    `This brief prepares you for ${meetingTitle}.`,
    `${participantsLine.replace(/^External participants:\s*/, 'Participants include ')} (${lastMetLine.replace(/^Last met:\s*/, 'last met ')}).`,
    `${commitmentsLine} ${updatesLine}`,
    unconfirmed.length > 0
      ? `Note that ${unconfirmed.map((u) => u.replace(/\.$/, '')).join('; ')}.`
      : 'All listed agenda items have supporting records in the active look-back window.',
  ];

  return sentences.join(' ');
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Strictly read-only Gmail fetch endpoint using ONLY a pre-configured server token
  app.post('/api/gmail/fetch', async (req, res) => {
    const body = req.body as {
      attendeeEmails?: unknown;
      lookbackMonths?: unknown;
      referenceDateIso?: unknown;
    };

    const rawEmails = Array.isArray(body.attendeeEmails) ? body.attendeeEmails : [];
    const attendeeEmails = Array.from(
      new Set(
        rawEmails
          .filter((e): e is string => typeof e === 'string')
          .map((e) => e.trim().toLowerCase())
          .filter((e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e))
      )
    ).slice(0, 60);

    const lookbackMonths = Math.min(
      12,
      Math.max(1, Number(body.lookbackMonths) || 6)
    );

    const gmailToken =
      process.env.GMAIL_ACCESS_TOKEN ||
      process.env.GOOGLE_GMAIL_READONLY_TOKEN ||
      '';

    if (!gmailToken) {
      res.status(200).json({
        available: false,
        messages: [],
        message:
          'No Gmail connection is available in this environment. Use the paste or file option, or ask your administrator to enable one.',
      });
      return;
    }

    if (attendeeEmails.length === 0) {
      res.status(400).json({
        available: true,
        messages: [],
        error: 'No valid attendee email addresses were supplied to search.',
      });
      return;
    }

    try {
      const refDate =
        typeof body.referenceDateIso === 'string' && /^\d{4}-\d{2}-\d{2}/.test(body.referenceDateIso)
          ? new Date(body.referenceDateIso.slice(0, 10) + 'T00:00:00Z')
          : new Date();
      const afterDate = new Date(
        Date.UTC(
          refDate.getUTCFullYear(),
          refDate.getUTCMonth() - lookbackMonths,
          refDate.getUTCDate()
        )
      );
      const afterQuery = `${afterDate.getUTCFullYear()}/${String(
        afterDate.getUTCMonth() + 1
      ).padStart(2, '0')}/${String(afterDate.getUTCDate()).padStart(2, '0')}`;

      const attendeeClause = attendeeEmails
        .map((email) => `from:${email} OR to:${email}`)
        .join(' OR ');
      const q = `(${attendeeClause}) after:${afterQuery}`;

      // Read-only GET list
      const listUrl = new URL(
        'https://gmail.googleapis.com/gmail/v1/users/me/messages'
      );
      listUrl.searchParams.set('q', q);
      listUrl.searchParams.set('maxResults', '40');

      const listResp = await fetch(listUrl.toString(), {
        method: 'GET',
        headers: { Authorization: `Bearer ${gmailToken}` },
      });

      if (!listResp.ok) {
        res.status(200).json({
          available: false,
          messages: [],
          message:
            'No Gmail connection is available in this environment. Use the paste or file option, or ask your administrator to enable one.',
        });
        return;
      }

      const listData = (await listResp.json()) as {
        messages?: Array<{ id: string }>;
      };
      const ids = (listData.messages ?? []).slice(0, 40).map((m) => m.id);

      const records = [];
      for (const id of ids) {
        const msgUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(
          id
        )}?format=full`;
        const msgResp = await fetch(msgUrl, {
          method: 'GET',
          headers: { Authorization: `Bearer ${gmailToken}` },
        });
        if (!msgResp.ok) continue;

        const msgData = (await msgResp.json()) as GmailMessageResponse;
        const headers = msgData.payload?.headers ?? [];
        const getHeader = (name: string) =>
          headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value ?? '';

        const fromParsed = parseAddressHeader(getHeader('From'))[0];
        const toParsed = [
          ...parseAddressHeader(getHeader('To')),
          ...parseAddressHeader(getHeader('Cc')),
        ];
        const rawDate = getHeader('Date');
        const parsedDate = rawDate ? new Date(rawDate) : new Date();
        const dateIso = Number.isNaN(parsedDate.getTime())
          ? new Date().toISOString().slice(0, 10)
          : parsedDate.toISOString().slice(0, 10);

        const subject = getHeader('Subject') || '(No subject)';
        const plainBody = extractPlainTextFromPayload(msgData.payload)
          .replace(/\r\n/g, '\n')
          .trim()
          .slice(0, MAX_BODY_CHARS);

        if (!fromParsed?.email) continue;

        records.push({
          id: `gmail-${msgData.id}`,
          kind: 'email',
          origin: 'gmail',
          originLabel: 'Gmail read-only',
          dateIso,
          fromName: fromParsed.name || fromParsed.email,
          fromEmail: fromParsed.email,
          toEmails: toParsed.map((t) => t.email),
          subject,
          body: plainBody,
        });
      }

      // Kept in memory for this request only; never stored or logged
      res.status(200).json({ available: true, messages: records });
    } catch {
      res.status(200).json({
        available: false,
        messages: [],
        message:
          'No Gmail connection is available in this environment. Use the paste or file option, or ask your administrator to enable one.',
      });
    }
  });

  // Optional AI opener endpoint: uses ONLY structured summary lines, never raw emails
  app.post('/api/ai/opener', async (req, res) => {
    const body = req.body as {
      meetingTitle?: unknown;
      summaryLines?: unknown;
    };

    const meetingTitle =
      typeof body.meetingTitle === 'string' && body.meetingTitle.trim()
        ? body.meetingTitle.trim().slice(0, 160)
        : 'Upcoming Meeting';

    const summaryLines = Array.isArray(body.summaryLines)
      ? body.summaryLines
          .filter((l): l is string => typeof l === 'string')
          .map((l) => l.trim().slice(0, 300))
          .filter(Boolean)
          .slice(0, 16)
      : [];

    if (summaryLines.length === 0) {
      res.status(400).json({ error: 'Structured summary lines are required.' });
      return;
    }

    const fallbackOpener = buildDeterministicOpenerFallback(meetingTitle, summaryLines);
    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (!apiKey) {
      res.status(200).json({
        opener: fallbackOpener,
        mode: 'SIMULATED AI',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Structured brief summary lines:\n${summaryLines.map((l) => `- ${l}`).join('\n')}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction:
            'Write a crisp 3 to 4 sentence executive pre-meeting opener using ONLY the structured summary lines supplied. Do not add any names, numbers, dates, intentions, or external context. For anything listed as not confirmed, explicitly state "not confirmed". Output plain prose only without bullet points or markdown.',
        },
      });

      const text = response.text?.trim();
      if (!text) {
        res.status(200).json({ opener: fallbackOpener, mode: 'SIMULATED AI' });
        return;
      }

      res.status(200).json({ opener: text, mode: 'Live Gemini' });
    } catch (err) {
      console.error(
        'Gemini opener fallback triggered:',
        err instanceof Error ? err.message : 'upstream error'
      );
      res.status(200).json({ opener: fallbackOpener, mode: 'SIMULATED AI' });
    }
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(distDir);

  if (isProd) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Executive Brief server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
