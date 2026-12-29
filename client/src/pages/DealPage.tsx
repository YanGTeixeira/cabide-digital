import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import styled from 'styled-components';
import type { Deal, DealRound } from '@/types';
import * as api from '@/utils/api';
import { formatDateTime, formatPrice } from '@/utils/format';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useDeal, useDealMutation } from '@/hooks/deals';
import { useTitle } from '@/hooks/useTitle';
import { Avatar, Button, ButtonLink, ErrorState, Field, Input, Loading, Panel, Textarea } from '@/components/ui';
import { CheckIcon } from '@/components/icons';
import { PhotoInput } from '@/components/PhotoInput';
import { Table, Tray } from '@/components/Tray';

const Page = styled.div`
  display: grid;
  gap: 24px;
`;
const Head = styled.header`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;

  h1 {
    flex: 1;
    min-width: min(100%, 200px);
    overflow-wrap: anywhere;
  }
`;
const State = styled.p<{ $wait: boolean }>`
  color: ${({ $wait }) => ($wait ? 'var(--accent-text)' : 'var(--ink-2)')};
  font-size: var(--text-lg);
  font-weight: 650;
`;
const Quote = styled.blockquote`
  margin: 0;
  overflow-wrap: anywhere;
  white-space: pre-line;

  cite {
    display: block;
    color: var(--ink-2);
    font-size: var(--text-sm);
    font-style: normal;
  }
`;
const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
`;
const Steps = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;

  > li {
    display: grid;
    grid-template-columns: 34px minmax(0, 1fr);
    gap: 14px;
    padding: 18px 0;
  }
  > li + li {
    border-top: 1px solid var(--line);
  }
  .mark {
    display: grid;
    place-items: center;
    width: 34px;
    height: 34px;
    border: 2px solid var(--steel);
    border-radius: 50%;
    font-weight: 700;
  }
  .done .mark {
    border-color: var(--sale);
    background: var(--sale);
    color: var(--surface);
  }
  .body {
    display: grid;
    justify-items: start;
    gap: 12px;
    padding-top: 5px;
    overflow-wrap: anywhere;
  }
  .quiet {
    color: var(--ink-2);
  }
  code {
    padding: 4px 12px;
    border: 2px dashed var(--steel);
    border-radius: var(--radius);
    font-family: inherit;
    font-size: var(--text-xl);
    font-weight: 750;
    letter-spacing: 0.14em;
  }
  .photos {
    display: flex;
    flex-wrap: wrap;
    gap: 10px;
  }
  .photos img {
    width: 120px;
    height: 150px;
    border-radius: var(--radius);
    object-fit: cover;
  }
  .photos > div {
    width: 120px;
  }
  form {
    display: grid;
    gap: 10px;
    width: min(100%, 460px);
  }
  .address {
    white-space: pre-line;
  }
`;
const Rounds = styled.details`
  summary {
    font-weight: 650;
    cursor: pointer;
  }
  ol {
    display: grid;
    gap: 12px;
    margin: 14px 0 0;
    padding-left: 20px;
  }
  span {
    display: block;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

/** Um campo e um botão: serve para endereço, rastreio, problema e motivo. */
function Ask({ label, button, value = '', max, long, required, onSend, onCancel, busy }: { label: string; button: string; value?: string; max: number; long?: boolean; required?: boolean; onSend: (text: string) => void; onCancel?: () => void; busy: boolean }) {
  const { t } = useT();
  const [text, setText] = useState(value);
  const props = { value: text, maxLength: max, required, onChange: (e: { target: { value: string } }) => setText(e.target.value) };
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSend(text.trim());
      }}
    >
      <Field label={label}>{long ? <Textarea rows={3} {...props} /> : <Input {...props} />}</Field>
      <Actions>
        <Button $variant="solid" disabled={busy}>
          {button}
        </Button>
        {onCancel && (
          <Button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
      </Actions>
    </form>
  );
}

function ProofForm({ busy, onSend }: { busy: boolean; onSend: (photos: string[]) => void }) {
  const { t } = useT();
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(0);
  return (
    <>
      <div className="photos">
        {photos.map((url, i) => (
          <PhotoInput key={url} label={t('shirtDetail.photoN', { n: i + 1 })} hint="" value={url} onUploaded={() => {}} onRemove={() => setPhotos(photos.filter((p) => p !== url))} onBusyChange={() => {}} />
        ))}
        {photos.length < 6 && <PhotoInput label={t('deal.addPhoto')} hint="" value={null} multiple onUploaded={(list) => setPhotos((p) => [...p, ...list.map((x) => x.url)].slice(0, 6))} onBusyChange={(d) => setUploading((n) => n + d)} />}
      </div>
      <Button $variant="solid" disabled={!photos.length || uploading > 0 || busy} onClick={() => onSend(photos)}>
        {t('deal.sendPhotos')}
      </Button>
    </>
  );
}

function Progress({ deal, act, busy }: { deal: Deal; act: (path: string, body?: object, done?: () => void) => void; busy: boolean }) {
  const { t, locale } = useT();
  const { confirm } = useFeedback();
  const [asking, setAsking] = useState(false);
  const { me, them, steps, offer } = deal;
  const name = deal.with.name;
  const [gives, gets] = [offer.give.length > 0, offer.get.length > 0];
  const checked = (!gives || me.proofOk) && (!gets || them.proofOk);
  const payer = offer.cashFrom === 'me' ? me : them;
  const paid = !offer.cashFrom || payer.paidOk;
  const ask = async (message: string, path: string) => (await confirm({ message, confirmLabel: t('common.confirm') })) && act(path);
  const over = deal.status === 'done';

  const list: { key: string; title: string; done: boolean; body: ReactNode }[] = [
    {
      key: 'proof',
      title: t('deal.step.proof'),
      done: over || checked,
      body: (
        <>
          {steps.proof && !me.proof.length && (
            <>
              {me.proofNote && <p>{t('deal.retryAsked', { name, note: me.proofNote })}</p>}
              <p>{t('deal.proofHelp')}</p>
              <code>{deal.code}</code>
              <ProofForm busy={busy} onSend={(photos) => act('proof', { photos })} />
            </>
          )}
          {gives && !me.proofOk && me.proof.length > 0 && <p className="quiet">{t('deal.proofWaiting', { name })}</p>}
          {gives && me.proofOk && <p className="quiet">{t('deal.proofYours')}</p>}
          {gets && !them.proof.length && !them.proofOk && <p className="quiet">{t('deal.proofTheirs', { name })}</p>}
          {them.proof.length > 0 && (
            <>
              <p>{t(steps.review ? 'deal.reviewHelp' : 'deal.reviewed', { name, code: deal.code })}</p>
              <div className="photos">
                {them.proof.map((url) => (
                  <a key={url} href={api.mediaUrl(url)} target="_blank" rel="noreferrer">
                    <img src={api.mediaUrl(url)} alt={t('deal.photoOf', { name })} />
                  </a>
                ))}
              </div>
            </>
          )}
          {steps.review &&
            (asking ? (
              <Ask label={t('deal.retryWhy')} button={t('deal.retry')} max={300} required busy={busy} onCancel={() => setAsking(false)} onSend={(note) => act('review', { ok: false, note }, () => setAsking(false))} />
            ) : (
              <Actions>
                <Button $variant="solid" disabled={busy} onClick={() => act('review', { ok: true })}>
                  {t('deal.approve')}
                </Button>
                <Button onClick={() => setAsking(true)}>{t('deal.retry')}</Button>
              </Actions>
            ))}
        </>
      ),
    },
  ];
  if (offer.cashFrom)
    list.push({
      key: 'pay',
      title: t('deal.step.pay', { value: formatPrice(offer.cash, locale) }),
      done: over || paid,
      body: !paid && (
        <>
          {!checked && <p className="quiet">{t('deal.afterProof')}</p>}
          {checked && <p>{t(offer.cashFrom === 'me' ? 'deal.payHelp' : 'deal.getPaidHelp', { name })}</p>}
          {steps.pay && (
            <Button $variant="solid" disabled={busy} onClick={() => ask(t('deal.confirmPaid', { value: formatPrice(offer.cash, locale), name }), 'paid')}>
              {t('deal.paid')}
            </Button>
          )}
          {offer.cashFrom === 'me' && me.paidAt && <p className="quiet">{t('deal.paidWaiting', { name })}</p>}
          {steps.confirmPay && (
            <>
              <p>{t('deal.theyPaid', { name })}</p>
              <Button $variant="solid" disabled={busy} onClick={() => ask(t('deal.confirmGotPaid', { value: formatPrice(offer.cash, locale) }), 'paid-ok')}>
                {t('deal.gotPaid')}
              </Button>
            </>
          )}
        </>
      ),
    });
  list.push({
    key: 'send',
    title: t('deal.step.send'),
    done: over || ((!gives || !!me.sentAt) && (!gets || !!them.sentAt)),
    body: !over && (
      <>
        {gets && !them.sentAt && <Ask key={me.address} label={t('deal.myAddress', { name })} button={t('common.save')} value={me.address} max={400} long busy={busy} onSend={(address) => act('address', { address })} />}
        {gives &&
          !me.sentAt &&
          (them.address ? (
            <p className="address">
              {t('deal.sendTo', { name })}
              <br />
              <strong>{them.address}</strong>
            </p>
          ) : (
            <p className="quiet">{t('deal.noAddress', { name })}</p>
          ))}
        {steps.send ? <Ask label={t('deal.tracking')} button={t('deal.sent')} max={80} busy={busy} onSend={(tracking) => act('sent', { tracking })} /> : gives && !me.sentAt && <p className="quiet">{t('deal.waitToSend')}</p>}
        {me.sentAt && <p className="quiet">{[t('deal.youSent'), me.tracking].filter(Boolean).join(': ')}</p>}
        {them.sentAt && <p>{[t('deal.theySent', { name }), them.tracking].filter(Boolean).join(': ')}</p>}
      </>
    ),
  });
  list.push({
    key: 'receive',
    title: t('deal.step.receive'),
    done: over,
    body: (
      <>
        {over && <p>{t(gets ? 'deal.finished' : 'deal.finishedSale')}</p>}
        {over && offer.get.length > 0 && <ButtonLink to={`/camisas/${offer.get[0].id}`}>{t('deal.seeShirt')}</ButtonLink>}
        {steps.receive && (
          <>
            <p>{t('deal.receiveHelp')}</p>
            <Button $variant="solid" disabled={busy} onClick={() => ask(t('deal.confirmReceived'), 'received')}>
              {t('deal.received')}
            </Button>
          </>
        )}
        {!over && gives && me.sentAt && !them.receivedAt && <p className="quiet">{t('deal.waitReceive', { name })}</p>}
        {!over && !me.sentAt && !them.sentAt && <p className="quiet">{t('deal.receiveLater')}</p>}
      </>
    ),
  });

  return (
    <Panel>
      <h2>{t('deal.progress')}</h2>
      <Steps>
        {list.map((s, i) => (
          <li key={s.key} className={s.done ? 'done' : undefined}>
            <span className="mark">{s.done ? <CheckIcon size={18} /> : i + 1}</span>
            <div className="body">
              <h3>
                {s.title}
                {s.done && <span className="sr-only"> ({t('deal.stepDone')})</span>}
              </h3>
              {s.body}
            </div>
          </li>
        ))}
      </Steps>
    </Panel>
  );
}

function Rate({ busy, onSend }: { busy: boolean; onSend: (body: { good: boolean; text: string }) => void }) {
  const { t } = useT();
  const [text, setText] = useState('');
  return (
    <Panel>
      <h2>{t('deal.rateTitle')}</h2>
      <div style={{ display: 'grid', gap: 14, maxWidth: 520 }}>
        <Field label={t('deal.rateText')}>
          <Input value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Actions>
          <Button $variant="solid" disabled={busy} onClick={() => onSend({ good: true, text: text.trim() })}>
            {t('deal.rateGood')}
          </Button>
          <Button disabled={busy} onClick={() => onSend({ good: false, text: text.trim() })}>
            {t('deal.rateBad')}
          </Button>
        </Actions>
      </div>
    </Panel>
  );
}

export function DealPage() {
  const id = useParams().id!;
  const { t, locale } = useT();
  const { confirm } = useFeedback();
  const query = useDeal(id);
  const [reporting, setReporting] = useState(false);
  const move = useDealMutation(({ path, body }: { path: string; body?: object }) => api.dealStep(id, path, body));
  useTitle(t('deal.title'));
  if (query.isError && !query.data) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!query.data) return <Loading />;
  const deal = query.data;
  const { offer, steps, status } = deal;
  const name = deal.with.name;
  const busy = move.isPending;
  const act = (path: string, body?: object, done?: () => void) => move.mutate({ path, body }, { onSuccess: done });
  const ask = async (message: string, label: string, path: string, body?: object) => (await confirm({ message, confirmLabel: label })) && act(path, body);
  const words = (r: DealRound) => {
    const side = (items: DealRound['give'], paid: boolean) => [...items.map((i) => i.name), paid && formatPrice(r.cash, locale)].filter(Boolean).join(' + ');
    return t('deal.summary', { give: side(r.give, r.cashFrom === 'me'), get: side(r.get, r.cashFrom === 'them') });
  };

  return (
    <Page>
      <Head>
        <Link to={`/pessoas/${deal.with.id}`} aria-label={name}>
          <Avatar person={deal.with} size={48} />
        </Link>
        <h1>{t('deal.with', { name })}</h1>
        {deal.with.id && <ButtonLink to={`/mensagens/${deal.with.id}`}>{t('notices.talk')}</ButtonLink>}
      </Head>
      <State role="status" $wait={deal.waiting}>
        {steps.answer ? t(deal.rounds.length > 1 ? 'deal.now.counter' : 'deal.now.answer', { name }) : status === 'open' ? t('deal.now.waiting', { name }) : t(`deal.now.${status}`)}
      </State>
      <Table>
        <Tray title={t('deal.youGive')} items={offer.give} cash={offer.cashFrom === 'me' ? offer.cash : 0} />
        <Tray title={t('deal.youGet')} items={offer.get} cash={offer.cashFrom === 'them' ? offer.cash : 0} />
      </Table>
      {offer.note && (
        <Quote>
          {offer.note}
          <cite>{offer.mine ? t('common.you') : name}</cite>
        </Quote>
      )}
      {steps.answer && (
        <Actions>
          <Button $variant="solid" disabled={busy} onClick={() => ask(t('deal.confirmAccept'), t('deal.accept'), 'accept', { round: deal.rounds.length })}>
            {t('deal.accept')}
          </Button>
          <ButtonLink to={`/negociacoes/${id}/contraproposta`}>{t('deal.counter')}</ButtonLink>
          <Button $variant="danger" disabled={busy} onClick={() => ask(t('deal.confirmRefuse'), t('deal.refuse'), 'refuse')}>
            {t('deal.refuse')}
          </Button>
        </Actions>
      )}
      {deal.problem && (
        <Panel role="alert">
          <h2>{t(deal.problem.mine ? 'deal.problemMine' : 'deal.problemTheirs', { name })}</h2>
          <Quote>{deal.problem.text}</Quote>
          <p style={{ margin: '12px 0' }}>{t('deal.problemHelp')}</p>
          {steps.solve && (
            <Button $variant="solid" disabled={busy} onClick={() => act('solved')}>
              {t('deal.solved')}
            </Button>
          )}
        </Panel>
      )}
      {(status === 'accepted' || status === 'done') && <Progress deal={deal} act={act} busy={busy} />}
      {steps.rate && deal.with.id && <Rate busy={busy} onSend={(body) => act('rate', body)} />}
      {(steps.withdraw || steps.problem) &&
        (reporting ? (
          <Panel style={{ maxWidth: 560 }}>
            <Ask label={t('deal.problemWhat')} button={t('deal.report')} max={1000} long required busy={busy} onCancel={() => setReporting(false)} onSend={(text) => act('problem', { text }, () => setReporting(false))} />
          </Panel>
        ) : (
          <Actions>
            {steps.withdraw && (
              <Button $variant="danger" disabled={busy} onClick={() => ask(t('deal.confirmCancel'), t('deal.cancel'), 'cancel')}>
                {t('deal.cancel')}
              </Button>
            )}
            {steps.problem && <Button onClick={() => setReporting(true)}>{t('deal.report')}</Button>}
          </Actions>
        ))}
      {deal.rounds.length > 1 && (
        <Rounds>
          <summary>{t('deal.history', { count: deal.rounds.length })}</summary>
          <ol>
            {deal.rounds.map((r, i) => (
              <li key={i}>
                {words(r)}
                <span>
                  {r.mine ? t('common.you') : name}, {formatDateTime(r.at, locale)}
                </span>
              </li>
            ))}
          </ol>
        </Rounds>
      )}
    </Page>
  );
}
