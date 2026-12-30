import { lazy, Suspense, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import type { History, Match, Sheet } from '@/types';
import * as api from '@/utils/api';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { useWhen } from '@/hooks/useWhen';
import { Button, IconButton, Modal } from '@/components/ui';
import { ArrowLeftIcon, CloseIcon } from '@/components/icons';
import { SourceText } from '@/components/ClubStory';
import { slug } from '@/utils/format';
import { paperOf } from '@/utils/papers';
import { saveBlob } from '@/utils/saveBlob';
import { Linked, LinkedTitle, MatchNames } from '@/components/Linked';

const FrontPage = lazy(() => import('@/components/FrontPage'));

export type Piece = History & { played?: Match | null; sheet?: Sheet | null };
const isCover = (h: Piece) => h.medium === 'edition' && !!h.played;

/** Guarda o lugar da folha enquanto as letras do jornal chegam. */
const Blank = styled.div`
  aspect-ratio: 1 / 1.38;
  background: #e9e3d3;
`;
const Cover = ({ piece, inner, linked }: { piece: Piece; inner?: Ref<HTMLDivElement>; linked?: boolean }) => (
  <Suspense fallback={<Blank />}>
    <FrontPage ref={inner} piece={piece} match={piece.played!} sheet={piece.sheet ?? null} linked={linked} />
  </Suspense>
);

const Wall = styled.ul`
  columns: 250px;
  column-gap: 28px;
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    margin-bottom: 32px;
    break-inside: avoid;
  }
  li > button {
    display: block;
    width: 100%;
    padding: 0;
    border: 0;
    background: none;
  }
  button > img {
    display: block;
    width: 100%;
    max-height: 420px;
    margin-bottom: 12px;
    border-radius: 2px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25), 0 8px 22px rgba(0, 0, 0, 0.12);
    object-fit: cover;
    object-position: top;
  }
  /* a capa é uma folha inteira, e na parede só se vê */
  .cover {
    display: block;
    margin-bottom: 12px;
    box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25), 0 8px 22px rgba(0, 0, 0, 0.12);
    pointer-events: none;
  }
  li > b {
    display: block;
    font-size: var(--text-md);
    font-weight: 700;
    line-height: 1.3;
    overflow-wrap: anywhere;
  }
  small {
    display: block;
    margin-top: 4px;
    color: var(--ink-2);
    font-size: var(--text-sm);
  }
`;

const Reader = styled(Modal)`
  width: min(1180px, calc(100vw - 24px));
  padding: 0;

  > div {
    display: grid;
    grid-template-columns: minmax(0, 1.5fr) minmax(300px, 1fr);
    height: min(860px, calc(100dvh - 24px));
  }
  > div[data-plain] {
    grid-template-columns: minmax(0, 1fr);
    height: auto;
  }
  .page {
    position: relative;
    min-height: 0;
    overflow: auto;
    background: #23201c;
  }
  .page .sheet {
    display: grid;
    width: 100%;
    min-height: 100%;
    place-items: center;
    padding: 16px;
    border: 0;
    background: none;
    cursor: zoom-in;
  }
  .page .sheet > img {
    display: block;
    max-width: 100%;
    max-height: calc(min(860px, 100dvh - 24px) - 32px);
    object-fit: contain;
  }
  .page .cover {
    display: block;
    width: min(100%, 720px);
  }
  .page[data-zoom] .cover {
    width: 1080px;
  }
  .page[data-zoom] .sheet {
    width: max-content;
    min-width: 100%;
    cursor: zoom-out;
  }
  .page[data-zoom] .sheet > img {
    max-width: none;
    max-height: none;
  }
  .told {
    min-width: 0;
    padding: 20px 24px 24px;
    overflow: auto;
  }
  .bar {
    display: flex;
    justify-content: end;
    gap: 4px;
    margin: -8px -12px 8px 0;
  }
  .told h2 {
    margin: 0;
    font-size: var(--text-xl);
    line-height: 1.2;
    overflow-wrap: anywhere;
  }
  .when {
    margin: 6px 0 0;
    color: var(--ink-2);
  }
  .text {
    margin: 18px 0 0;
    line-height: 1.6;
    overflow-wrap: anywhere;
    white-space: pre-line;
  }
  .source {
    margin: 18px 0 0;
    color: var(--ink-2);
    font-size: var(--text-sm);
    overflow-wrap: anywhere;
  }
  .tools {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-top: 24px;
  }
  @media (max-width: 760px) {
    > div {
      display: block;
      height: auto;
    }
    .page {
      max-height: 62dvh;
    }
    .page .sheet > img {
      max-height: calc(62dvh - 32px);
    }
    /* fechar e passar ficam à mão, sem rolar até o texto */
    > div:not([data-plain]) .bar {
      position: absolute;
      top: 8px;
      right: 8px;
      margin: 0;
      border-radius: var(--radius);
      background: var(--surface);
    }
  }
`;

const useCredit = () => {
  const { t } = useT();
  const when = useWhen();
  return (h: History) => [h.medium === 'edition' ? paperOf(h.date).name : h.outlet || t(`archive.medium.${h.medium!}`), when(h)].filter(Boolean).join(', ');
};

/** A peça de perto: a página do lado, o texto do outro. `tools` são os botões de quem abriu. */
export function ArchiveReader({ pieces, start, onClose, tools }: { pieces: Piece[]; start: string; onClose: () => void; tools?: (item: Piece, close: () => void) => ReactNode }) {
  const { t } = useT();
  const credit = useCredit();
  const ref = useRef<HTMLDialogElement>(null);
  const [at, setAt] = useState(() => Math.max(0, pieces.findIndex((p) => p.id === start)));
  const [zoom, setZoom] = useState(false);
  useEffect(() => ref.current?.showModal(), []);
  const item = pieces[Math.min(at, pieces.length - 1)];
  const close = () => ref.current?.close();
  const cover = isCover(item);
  const folha = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const { notifyError } = useFeedback();
  async function download() {
    setSaving(true);
    try {
      const { toBlob } = await import('html-to-image');
      const node = folha.current!;
      // com a altura copiada junto, o texto em colunas não se divide direito na cópia
      const includeStyleProperties = [...getComputedStyle(node)].filter((p) => !['height', 'block-size', 'grid-template-rows'].includes(p));
      const blob = await toBlob(node, { pixelRatio: 1400 / node.offsetWidth, includeStyleProperties });
      saveBlob(blob!, `${slug(item.name)}.png`);
    } catch (err) {
      notifyError(err);
    } finally {
      setSaving(false);
    }
  }
  const page = useRef<HTMLDivElement>(null);
  const go = (by: number) => {
    setZoom(false);
    page.current?.scrollTo(0, 0);
    setAt((n) => (n + by + pieces.length) % pieces.length);
  };
  // na janela, e não na folha: um botão que se desliga leva o foco embora
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // com a página ampliada, as setas rolam a imagem
      if (zoom || pieces.length < 2) return;
      if (e.key === 'ArrowRight') go(1);
      if (e.key === 'ArrowLeft') go(-1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });
  return (
    <Reader
      ref={ref}
      aria-labelledby="piece-title"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && close()}
    >
      <div data-plain={item.photo || cover ? undefined : true}>
        {(item.photo || cover) && (
          <div className="page" ref={page} data-zoom={zoom || undefined}>
            {cover ? (
              // a capa tem links dentro, por isso não é um botão: pelo teclado, amplia-se pelo que está ao lado
              <div className="sheet" onClick={() => setZoom((z) => !z)}>
                <span className="cover" key={item.id}>
                  <Cover piece={item} inner={folha} linked />
                </span>
              </div>
            ) : (
              <button className="sheet" onClick={() => setZoom((z) => !z)} aria-label={t(zoom ? 'archive.fit' : 'archive.zoom')}>
                <img key={item.id} src={api.mediaUrl(item.photo!)} alt={item.name} />
              </button>
            )}
          </div>
        )}
        <div className="told">
          <div className="bar">
            {pieces.length > 1 && (
              <>
                <IconButton aria-label={t('archive.prev')} onClick={() => go(-1)}>
                  <ArrowLeftIcon />
                </IconButton>
                <IconButton aria-label={t('archive.next')} onClick={() => go(1)} style={{ transform: 'scaleX(-1)' }}>
                  <ArrowLeftIcon />
                </IconButton>
              </>
            )}
            <IconButton autoFocus aria-label={t('common.close')} onClick={close}>
              <CloseIcon />
            </IconButton>
          </div>
          <h2 id="piece-title">
            <Linked text={item.name} mentions={item.mentions} />
          </h2>
          <p className="when">{credit(item)}</p>
          {cover && <p className="text">{t('archive.fiction')}</p>}
          {item.text && (
            <p className="text">
              <Linked text={item.text} mentions={item.mentions} />
            </p>
          )}
          {item.played && (
            <p className="text">
              {t('sheet.theMatch')}{' '}
              <MatchNames match={item.played} self={item.slug} />
            </p>
          )}
          <p className="source">
            <SourceText source={item.source} />
            {item.author && (
              <>
                <br />
                {t('team.toldBy')}{' '}
                <Link to={`/pessoas/${item.author.id}`}>
                  <u>{item.author.name}</u>
                </Link>
              </>
            )}
          </p>
          <div className="tools">
            {cover && (
              <>
                <Button $variant="solid" disabled={saving} onClick={download}>
                  {t('archive.download')}
                </Button>
                <Button onClick={() => setZoom((z) => !z)}>{t(zoom ? 'archive.fit' : 'archive.zoom')}</Button>
              </>
            )}
            {tools?.(item, close)}
          </div>
        </div>
      </div>
    </Reader>
  );
}

const SHOWN = 12;
export function ArchiveWall({ pieces, onOpen }: { pieces: Piece[]; onOpen: (h: Piece) => void }) {
  const { t } = useT();
  const credit = useCredit();
  const [all, setAll] = useState(false);
  return (
    <>
      <Wall>
        {(all ? pieces : pieces.slice(0, SHOWN)).map((h) => (
          <li key={h.id}>
            <button onClick={() => onOpen(h)} aria-label={t('archive.open', { name: h.name })}>
              {isCover(h) ? (
                <span className="cover" aria-hidden>
                  <Cover piece={{ ...h, photo: h.thumb }} />
                </span>
              ) : (
                h.photo && <img src={api.mediaUrl(h.photo)} alt="" loading="lazy" />
              )}
            </button>
            <b>
              <LinkedTitle text={h.name} mentions={h.mentions} onOpen={() => onOpen(h)} />
            </b>
            <small>{credit(h)}</small>
          </li>
        ))}
      </Wall>
      {!all && pieces.length > SHOWN && <Button onClick={() => setAll(true)}>{t('archive.all', { n: pieces.length })}</Button>}
    </>
  );
}

const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 10px;

  button {
    padding: 0;
    border: 0;
    background: none;
  }
  /* a linha do tempo também manda nas imagens dela */
  && img {
    display: block;
    width: 76px;
    height: 76px;
    margin: 0;
    border-radius: 2px;
    object-fit: cover;
    object-position: top;
  }
`;
/** As peças de um jogo, pequenas, ao lado do que está sendo contado. */
export function ArchiveRow({ pieces, onOpen }: { pieces: Piece[]; onOpen: (h: Piece) => void }) {
  const { t } = useT();
  const shown = pieces.filter((p) => p.thumb && p.medium !== 'edition');
  if (!shown.length) return null;
  return (
    <Row>
      {shown.map((p) => (
        <button key={p.id} onClick={() => onOpen(p)} aria-label={t('archive.open', { name: p.name })}>
          <img src={api.mediaUrl(p.thumb!)} alt="" loading="lazy" />
        </button>
      ))}
    </Row>
  );
}
