import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { Privacy, Shirt } from '@/types';
import { mediaUrl } from '@/utils/api';
import { formatPartialDate, formatPrice, slug } from '@/utils/format';
import { useT } from '@/contexts/LocaleContext';
import { LockIcon, UsersIcon } from '@/components/icons';
import { MatchLine } from '@/components/MatchLine';

const Section = styled.section`
  display: grid;
  gap: 12px;
  padding-top: 20px;
  border-top: 1px solid var(--line);

  h2 {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  h2 span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-weight: 400;
    font-stretch: 100%;
  }
  p {
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .quiet {
    color: var(--ink-2);
  }
  a:hover {
    text-decoration: underline;
  }
`;
const Row = styled.div`
  display: flex;
  gap: 14px;

  > div {
    display: grid;
    align-content: start;
    gap: 2px;
    min-width: 0;
  }
`;
const TextButton = styled.button`
  justify-self: start;
  min-height: 32px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--accent-text);
  font-weight: 650;

  &:hover {
    text-decoration: underline;
  }
`;
const Photo = styled.a`
  flex-shrink: 0;
  width: 72px;
  height: 84px;
  overflow: hidden;
  border-radius: var(--radius-photo);
  background: var(--surface-2);

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
`;

const thumb = (url: string) => url.replace(/\.webp$/, '_t.webp');
function Thumb({ url, label }: { url: string; label: string }) {
  return (
    <Photo href={mediaUrl(url)} target="_blank" rel="noreferrer">
      <img src={mediaUrl(thumb(url))} alt={label} loading="lazy" />
    </Photo>
  );
}

/** Assinaturas, jogos, procedência e valores. O servidor só manda o que quem olha pode ver. */
export function ShirtRecord({ shirt, onShow }: { shirt: Shirt; onShow?: (mark: string) => void }) {
  const { t, locale } = useT();
  const { autographs, matches, provenance, paid, worth, receipts } = shirt;
  // o dono vê ao lado do título quem mais enxerga aquela parte
  const badge = (part: keyof Privacy) => {
    const who = shirt.privacy?.[part];
    if (!who || who === 'public') return null;
    const Icon = who === 'private' ? LockIcon : UsersIcon;
    return (
      <span>
        <Icon size={14} />
        {t(`visibility.${who}`)}
      </span>
    );
  };
  const when = (date: string) => date && formatPartialDate(date, locale);
  const origin = [provenance.how, provenance.from, when(provenance.date)].filter(Boolean).join(', ');
  return (
    <>
      {autographs.length > 0 && (
        <Section>
          <h2>{t('autographs.title')}</h2>
          {autographs.map((a, i) => (
            <Row key={i}>
              {a.photo && <Thumb url={a.photo} label={`${t('autographs.photo')}: ${a.signer}`} />}
              <div>
                <Link to={`/jogadores/${slug(a.signer)}`}>
                  <strong>{a.signer}</strong>
                </Link>
                <p className="quiet">{[when(a.date), a.place].filter(Boolean).join(', ')}</p>
                {a.notes && <p>{a.notes}</p>}
                {a.spot && onShow && <TextButton onClick={() => onShow(`a${i}`)}>{t(a.ink ? 'marks.showInk' : 'marks.show')}</TextButton>}
                {a.certificate && (
                  <a href={mediaUrl(a.certificate)} target="_blank" rel="noreferrer">
                    <u>{t('autographs.certificate')}</u>
                  </a>
                )}
              </div>
            </Row>
          ))}
        </Section>
      )}
      {matches.length > 0 && (
        <Section>
          <h2>{t('matches.title')}</h2>
          {matches.map(({ match, relation, notes }) => (
            <div key={match.id}>
              <Link to={`/jogos/${match.id}`}>
                <MatchLine match={match} />
              </Link>
              <p>{t(`relation.${relation}`)}</p>
              {notes && <p className="quiet">{notes}</p>}
            </div>
          ))}
        </Section>
      )}
      {(origin || provenance.notes) && (
        <Section>
          <h2>
            {t('provenance.title')} {badge('provenance')}
          </h2>
          {origin && <p>{origin}</p>}
          {provenance.notes && <p className="quiet">{provenance.notes}</p>}
        </Section>
      )}
      {(paid !== null || worth !== null || receipts.length > 0) && (
        <Section>
          <h2>
            {t('value.title')} {badge('value')}
          </h2>
          {(['paid', 'worth'] as const).map(
            (key) =>
              shirt[key] !== null && (
                <p key={key}>
                  {t(`value.${key}`).replace(/ \(.*\)$/, '')}: <strong>{formatPrice(shirt[key], locale)}</strong>
                </p>
              )
          )}
          {receipts.length > 0 && (
            <Row>
              {receipts.map((url) => (
                <Thumb key={url} url={url} label={t('value.receipt')} />
              ))}
            </Row>
          )}
        </Section>
      )}
    </>
  );
}
