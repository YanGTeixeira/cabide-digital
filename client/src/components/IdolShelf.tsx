import styled from 'styled-components';
import type { History } from '@/types';
import * as api from '@/utils/api';

/** Prateleira de madeira: cada ídolo é um retrato ou a camisa dele de costas, com o nome. */
const Shelf = styled.ul`
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  padding: 0;
  overflow: hidden;
  list-style: none;

  li {
    position: relative;
    flex: 0 0 156px;
    padding-top: 22px;
  }
  li::after {
    content: '';
    position: absolute;
    top: 178px;
    left: 0;
    width: 1400px;
    height: 13px;
    background: linear-gradient(#a9794c, #6f4a2b 70%, #4d321b);
    box-shadow: 0 8px 9px -4px rgba(0, 0, 0, 0.35);
    pointer-events: none;
  }
  button {
    display: block;
    width: 100%;
    padding: 0 8px 10px;
    border: 0;
    background: none;
    text-align: center;
  }
  button:focus-visible {
    outline-offset: -3px;
  }
  svg,
  img {
    display: block;
    width: 126px;
    height: 156px;
    margin: 0 auto 26px;
    transition: transform 0.2s;
  }
  img {
    border: 6px solid #6f4a2b;
    border-bottom-width: 7px;
    border-radius: 2px;
    object-fit: cover;
  }
  button:hover svg,
  button:hover img {
    transform: translateY(-4px);
  }
  b {
    display: block;
    overflow-wrap: anywhere;
    font-weight: 700;
    line-height: 1.25;
  }
  small {
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  @media (max-width: 560px) {
    li {
      flex-basis: 50%;
    }
  }
`;

export function JerseyBack({ name, number, color }: { name: string; number: string; color: string }) {
  const label = name.toLocaleUpperCase('pt-BR');
  // nome comprido vai em duas linhas, em vez de espremido
  const cut = label.length > 9 ? label.indexOf(' ') : -1;
  const lines = cut > 0 ? [label.slice(0, cut), label.slice(cut + 1)] : [label];
  return (
    <svg viewBox="0 0 126 156" aria-hidden>
      <path d="M44 8 14 20 2 58l22 8 3-9v93q36 7 72 0V57l3 9 22-8-12-38L82 8q-19 11-38 0z" fill={color} />
      <path d="M44 8q19 16 38 0l-4-2q-15 9-30 0z" fill="#fff" opacity=".55" />
      <path d="M27 57v93q5 1 9 1.500V40zM99 57v93q-5 1-9 1.500V40z" fill="#000" opacity=".12" />
      {lines.map((line, i) => (
        <text key={i} x="63" y={lines.length > 1 ? 45 + i * 13 : 52} textAnchor="middle" fill="#fff" fontSize={lines.length > 1 ? 11 : 13} fontWeight="750" textLength={line.length > (lines.length > 1 ? 8 : 7) ? 62 : undefined} lengthAdjust="spacingAndGlyphs">
          {line}
        </text>
      ))}
      {number && (
        <text x="63" y="114" textAnchor="middle" fill="#fff" fontSize="58" fontWeight="800">
          {number}
        </text>
      )}
    </svg>
  );
}

export const idolYears = (h: History) => (h.year && h.until && h.until !== h.year ? `${h.year}–${h.until}` : h.year ? String(h.year) : '');

export function IdolShelf({ idols, color, onOpen }: { idols: History[]; color: string; onOpen: (h: History) => void }) {
  return (
    <Shelf>
      {idols.map((h) => (
        <li key={h.id}>
          <button onClick={() => onOpen(h)}>
            {h.thumb ? <img src={api.mediaUrl(h.thumb)} alt="" loading="lazy" /> : <JerseyBack name={h.name} number={h.number} color={color} />}
            <b>{h.name}</b>
            <small>{idolYears(h)}</small>
          </button>
        </li>
      ))}
    </Shelf>
  );
}
