import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';

import { ReportSheet } from '@/components/report/ReportSheet';
import type { ReportTarget } from '@/lib/reports';

type Params = { report?: string; content?: string; from?: string; to?: string; mood?: string };

/**
 * Opens the report sheet when the keyboard sends the user here to say more:
 * `flittryaiapp://home?report=translation&content=…&from=fr&to=en&mood=…` (Translate → Report →
 * Something else). The reason is already "other", so the sheet starts at the details. The link's
 * values are only what the keyboard showed (Flittry's translation, never the pasted message).
 */
export function KeyboardReportOpener() {
  const params = useLocalSearchParams<Params>();
  const { report, content, from, to, mood } = params;
  const target = useMemo<ReportTarget | null>(
    () =>
      report === 'translation'
        ? {
            kind: 'translation',
            content: content?.slice(0, 1000),
            screen: 'keyboard/translate',
            mood,
            demo: true,
            reason: 'other',
            context: { ...(from && { translate_from: from }), ...(to && { translate_to: to }) },
          }
        : null,
    [report, content, from, to, mood],
  );
  // The link last closed, so it doesn't open again; a new report from the keyboard does.
  const key = target ? [report, content, from, to, mood].join('|') : null;
  const [closed, setClosed] = useState<string | null>(null);

  if (!target || key === closed) return null;
  return (
    <ReportSheet
      target={target}
      visible
      onClose={() => {
        setClosed(key);
        router.setParams({ report: undefined, content: undefined, from: undefined, to: undefined, mood: undefined });
      }}
    />
  );
}
