import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import styled from 'styled-components';
import * as api from '@/utils/api';
import { slug } from '@/utils/format';
import { useAuth } from '@/contexts/AuthContext';
import { useT } from '@/contexts/LocaleContext';
import { useViewAs } from '@/contexts/ViewAsContext';
import { useSaveSponsor, useSponsors } from '@/hooks/sponsors';
import { useTitle } from '@/hooks/useTitle';
import { Button, EmptyState, ErrorState, Field, Input, Loading, PageHeader } from '@/components/ui';

const Hint = styled.p`
  max-width: 60ch;
  margin-bottom: 24px;
  color: var(--ink-2);
`;
/** Cada linha é um patrocinador; as marcas são os anos em que ele aparece numa camisa, todos na mesma régua. */
const Rows = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;

  a,
  .axis {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 3fr);
    align-items: center;
    gap: 6px 28px;
    padding: 14px 10px;
  }
  .axis {
    padding-block: 0 6px;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-variant-numeric: tabular-nums;
  }
  .axis span {
    grid-column: 2;
    display: flex;
    justify-content: space-between;
  }
  a {
    border-top: 1px solid var(--line);
  }
  a:hover {
    background: var(--surface-2);
  }
  b {
    display: block;
    overflow-wrap: anywhere;
    font-size: var(--text-lg);
    font-weight: 700;
    line-height: 1.25;
  }
  small {
    display: -webkit-box;
    overflow: hidden;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
  @media (max-width: 640px) {
    a {
      grid-template-columns: minmax(0, 1fr);
    }
    .axis {
      grid-template-columns: minmax(0, 1fr);
    }
    .axis span {
      grid-column: 1;
    }
  }
`;
const Track = styled.span`
  position: relative;
  height: 20px;
  margin: 0 7px;
  background: linear-gradient(var(--line), var(--line)) center / 100% 2px no-repeat;

  i {
    position: absolute;
    top: 3px;
    width: 14px;
    height: 14px;
    margin-left: -7px;
    border-radius: 50%;
    background: var(--accent-text);
  }
`;
const Add = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: end;
  gap: 10px;
  max-width: 560px;
  margin-top: 40px;

  label {
    flex: 1 1 240px;
  }
  p {
    flex-basis: 100%;
    margin: 0;
    color: var(--danger);
    font-weight: 600;
  }
`;

function AddSponsor({ owner, known }: { owner: string; known: string[] }) {
  const { t } = useT();
  const navigate = useNavigate();
  const save = useSaveSponsor();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    const key = slug(name);
    if (!key || name.includes(',')) return setError(t('sponsors.badName'));
    if (!known.includes(key)) {
      try {
        await save.mutateAsync({ slug: key, name: name.trim() });
      } catch {
        return; // o aviso já apareceu
      }
    }
    navigate(`/pessoas/${owner}/patrocinadores/${key}`, { state: { edit: true } });
  }
  return (
    <Add onSubmit={submit} noValidate>
      <Field label={t('sponsors.name')}>
        <Input
          value={name}
          maxLength={80}
          onChange={(e) => {
            setName(e.target.value);
            setError('');
          }}
        />
      </Field>
      <Button disabled={save.isPending}>{t('sponsors.add')}</Button>
      {error && <p role="alert">{error}</p>}
    </Add>
  );
}

export function SponsorsPage() {
  const id = useParams().id!;
  const { user } = useAuth();
  const { viewAs } = useViewAs();
  const { t } = useT();
  const person = useQuery({ queryKey: ['user', id], queryFn: () => api.fetchUser(id) });
  const query = useSponsors(id);
  useTitle(t('record.sponsors'));
  if (person.isError) return <ErrorState error={person.error} onRetry={person.refetch} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!person.data || !query.data) return <Loading />;
  const own = id === user?.id && !viewAs;
  const sponsors = query.data;
  const years = sponsors.flatMap((s) => s.years);
  const [first, last] = [Math.min(...years), Math.max(...years)];
  const at = (year: number) => (last === first ? 50 : ((year - first) / (last - first)) * 100);
  return (
    <>
      <PageHeader>
        <h1>{t('record.sponsors')}</h1>
        <p>
          <Link to={`/pessoas/${id}`}>
            <u>{t('sponsors.of', { name: person.data.user.name })}</u>
          </Link>
        </p>
      </PageHeader>
      {own && <Hint>{t('sponsors.hint')}</Hint>}
      {sponsors.length ? (
        <Rows>
          {last > first && (
            <li className="axis" aria-hidden>
              <span>
                <span>{first}</span>
                <span>{last}</span>
              </span>
            </li>
          )}
          {sponsors.map((s) => (
            <li key={s.slug}>
              <Link to={`/pessoas/${id}/patrocinadores/${s.slug}`}>
                <span>
                  <b>{s.name}</b>
                  <small>{s.text || s.years.join(', ')}</small>
                </span>
                <Track aria-hidden>
                  {s.years.map((y) => (
                    <i key={y} title={String(y)} style={{ left: `${at(y)}%` }} />
                  ))}
                </Track>
              </Link>
            </li>
          ))}
        </Rows>
      ) : (
        <EmptyState>{t('sponsors.empty')}</EmptyState>
      )}
      {own && <AddSponsor owner={id} known={sponsors.map((s) => s.slug)} />}
    </>
  );
}
