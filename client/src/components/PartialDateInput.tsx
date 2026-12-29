import { useState } from 'react';
import styled from 'styled-components';
import { parsePartialDate, partialDateText } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { Input } from '@/components/ui';

const Hint = styled.span`
  color: var(--danger);
  font-size: var(--text-sm);
`;

/** Data que aceita só o ano ou só mês e ano. O que não der pra entender segue como está e o servidor recusa. */
export function PartialDateInput({ value, onChange }: { value: string; onChange: (iso: string) => void }) {
  const { t } = useT();
  const [text, setText] = useState(() => partialDateText(value));
  const [touched, setTouched] = useState(false);
  const bad = touched && parsePartialDate(text) === null;
  return (
    <>
      <Input
        value={text}
        maxLength={10}
        placeholder={t('record.datePlaceholder')}
        aria-invalid={bad}
        onBlur={() => setTouched(true)}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parsePartialDate(e.target.value) ?? e.target.value);
        }}
      />
      {bad && <Hint role="alert">{t('record.dateBad')}</Hint>}
    </>
  );
}
