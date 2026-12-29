import type { History } from '@/types';
import { useT } from '@/contexts/LocaleContext';
import { idolYears } from '@/components/IdolShelf';

/** Quando foi, do jeito que cada tipo de história conta. */
export function useWhen() {
  const { t } = useT();
  return (h: History) => {
    if (h.kind === 'match') return '';
    if (h.kind === 'fact') return t(`history.topic.${h.topic!}`);
    if (h.kind === 'stadium' && h.year && !h.until) return t('history.since', { year: h.year });
    if (h.kind === 'idol' || h.kind === 'coach' || h.kind === 'stadium') return idolYears(h);
    return h.decade ? t('crests.decade', { year: Math.floor(h.year! / 10) * 10 }) : String(h.year);
  };
}
