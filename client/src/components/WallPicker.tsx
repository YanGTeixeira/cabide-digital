import styled from 'styled-components';
import type { Wall } from '@/types';
import { WALLS } from '@/utils/rooms';
import { useT } from '@/contexts/LocaleContext';

const Walls = styled.fieldset`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin: 0;
  padding: 0;
  border: 0;

  legend {
    margin-bottom: 6px;
    padding: 0;
    font-weight: 600;
  }
  label {
    display: grid;
    justify-items: center;
    gap: 4px;
    font-size: var(--text-sm);
    cursor: pointer;
  }
  span {
    width: 76px;
    height: 46px;
    border: 1px solid var(--line);
    border-bottom: 8px solid #6d4c33;
    border-radius: var(--radius-photo);
  }
  input {
    position: absolute;
    opacity: 0;
  }
  input:checked + span {
    outline: 3px solid var(--accent-text);
    outline-offset: 2px;
  }
  input:focus-visible + span {
    outline: 3px dashed var(--accent-text);
    outline-offset: 2px;
  }
`;

export function WallPicker({ value, onChange }: { value: Wall; onChange: (wall: Wall) => void }) {
  const { t } = useT();
  return (
    <Walls>
      <legend>{t('rooms.wall')}</legend>
      {(Object.keys(WALLS) as Wall[]).map((w) => (
        <label key={w}>
          <input type="radio" name="wall" checked={value === w} onChange={() => onChange(w)} />
          <span style={{ background: WALLS[w].color }} />
          {t(`wall.${w}`)}
        </label>
      ))}
    </Walls>
  );
}
