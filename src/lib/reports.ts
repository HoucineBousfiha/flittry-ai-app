import { getLanguage } from '@/i18n';
import { Sentry } from '@/lib/sentry';

/**
 * Reports (App Store guideline 1.2 and the generative-AI review rules: content the app writes for
 * the user must be reportable). Every report lands in Sentry → User Feedback (project
 * flittry-ai-app), tagged so it can be filtered: what was reported, why, where, in which mood.
 *
 * Reported content is Flittry's own text (a reply, a persona, a rewrite): never the message the
 * user received, which Flittry never stores.
 */

/** What is reported. Content written by Flittry, or a general problem / idea. */
export type ReportKind =
  /** An AI reply (keyboard panel, Home later). */
  | 'reply'
  /** The texting persona and card (onboarding screen 14). */
  | 'persona'
  /** "Here's what we heard" (onboarding screen 13). */
  | 'recap'
  /** A text rewritten in a mood (onboarding screen 10, glow-up). */
  | 'rewrite'
  /** The demo reply on the Aha screen (onboarding screen 5). */
  | 'demo_reply'
  /** A translation in the keyboard's Translate panel (sent by the keyboard itself). */
  | 'translation'
  /** A custom mood's generated preview (later). */
  | 'custom_mood'
  /** Settings → Help. */
  | 'problem'
  | 'idea';

/** Why content is reported. Problems and ideas have no reason. */
export const REPORT_REASONS = ['offensive', 'sexual', 'harassment', 'harmful', 'wrong', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Kinds about content Flittry wrote (ask for a reason); the rest are free-text feedback. */
export const isContentReport = (kind: ReportKind) => kind !== 'problem' && kind !== 'idea';

/** The thing being reported, as the screen knows it. */
export type ReportTarget = {
  kind: ReportKind;
  /** The reported text itself (a reply, a persona line…), if there is one. */
  content?: string;
  /** Where it was shown, e.g. "onboarding/persona". */
  screen: string;
  mood?: string;
  /** True while the content is demo text, not yet written by the AI (until M5). */
  demo?: boolean;
  /** The reason already picked elsewhere (the keyboard's "Something else"): the form skips to details. */
  reason?: ReportReason;
  /** More tags for Sentry, e.g. a translation's languages. */
  context?: Record<string, string>;
};

export type Report = ReportTarget & {
  reason?: ReportReason;
  details?: string;
  /** Only when the user gives it, to get an answer. */
  email?: string;
};

/** English labels in the report itself, so every report reads the same in Sentry. */
const REASON_LABEL: Record<ReportReason, string> = {
  offensive: 'Offensive or hateful',
  sexual: 'Sexual or too explicit',
  harassment: 'Bullying or harassment',
  harmful: 'Dangerous or harmful',
  wrong: 'Wrong or makes no sense',
  other: 'Something else',
};

const KIND_LABEL: Record<ReportKind, string> = {
  reply: 'AI reply',
  persona: 'Texting persona',
  recap: '"Here\'s what we heard"',
  rewrite: 'Mood rewrite',
  demo_reply: 'Demo reply (Aha screen)',
  translation: 'AI translation',
  custom_mood: 'Custom mood',
  problem: 'Problem report',
  idea: 'Feedback / idea',
};

/** The text Sentry shows as the feedback message. */
export function reportMessage({ kind, reason, details, content }: Report) {
  return [
    reason ? `${KIND_LABEL[kind]} reported: ${REASON_LABEL[reason]}` : KIND_LABEL[kind],
    details?.trim() && `Details: ${details.trim()}`,
    content?.trim() && `Reported content: “${content.trim()}”`,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/** A picture the user attached (a screenshot, usually), as the picker gives it. */
export type ReportImage = {
  base64: string;
  mimeType: string;
  fileName: string;
};

/** The most pictures one report can carry. */
export const MAX_REPORT_IMAGES = 3;

/** Base64 → bytes, for Sentry attachments (a string would be sent as text). */
function bytesOf(base64: string) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Sends a report to Sentry User Feedback, with any attached pictures (shown on the feedback in
 * Sentry). Sentry keeps it and retries if the phone is offline.
 */
export function sendReport(report: Report, images: ReportImage[] = []) {
  const email = report.email?.trim() || undefined;
  const attachments = images.slice(0, MAX_REPORT_IMAGES).map((image, i) => ({
    filename: image.fileName || `screenshot-${i + 1}.jpg`,
    data: bytesOf(image.base64),
    contentType: image.mimeType,
  }));
  return Sentry.captureFeedback(
    {
      message: reportMessage(report),
      email,
      source: 'flittry-app',
      url: `flittry://${report.screen}`,
      tags: {
        report_kind: report.kind,
        report_reason: report.reason ?? 'none',
        report_source: 'app',
        screen: report.screen,
        mood: report.mood ?? 'none',
        app_language: getLanguage(),
        demo_content: report.demo ? 'yes' : 'no',
        pictures: String(attachments.length),
        ...report.context,
      },
    },
    { attachments },
  );
}
