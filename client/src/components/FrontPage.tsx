import '@fontsource/unifrakturcook/latin-700.css';
import '@fontsource/old-standard-tt/latin-400.css';
import '@fontsource/old-standard-tt/latin-700.css';
import '@fontsource/old-standard-tt/latin-400-italic.css';
import '@fontsource/abril-fatface/latin-400.css';
import '@fontsource/anton/latin-400.css';
import '@fontsource/roboto-slab/latin-400.css';
import '@fontsource/roboto-slab/latin-800.css';
import '@fontsource/pt-serif/latin-400.css';
import '@fontsource/pt-serif/latin-700.css';
import { forwardRef, useState } from 'react';
import styled from 'styled-components';
import type { Goal, History, Lineup, Match, Sheet, Mention } from '@/types';
import { Linked, mentionsOf } from '@/components/Linked';
import * as api from '@/utils/api';
import { paperOf } from '@/utils/papers';
import { inOrder } from '@/components/MatchSheet';
import dobras from '@/assets/papel/dobras.webp';
import falhas from '@/assets/papel/falhas.webp';
import grao from '@/assets/papel/grao.webp';
import idade from '@/assets/papel/idade.webp';
import verso from '@/assets/papel/verso.webp';

/**
 * A folha inteira é medida em `cqw` (centésimos da largura dela): a mesma capa serve de miniatura, de página aberta e
 * de imagem para baixar. Cada época muda papel, letra, colunas e cores pelo `data-era`.
 */
const Fit = styled.div`
  container-type: inline-size;
  width: 100%;
  text-align: left;
`;
const Paper = styled.article`
  --ink: #17140f;
  --spot: var(--ink);
  --rule: 0.12cqw solid var(--ink);
  --body: 'Old Standard TT', serif;
  --head: 'Old Standard TT', serif;
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 1.6cqw;
  min-height: 138cqw;
  padding: 4cqw 4cqw 3cqw;
  background: #fff;
  color: var(--ink);
  font: 400 1.62cqw/1.32 var(--body);
  overflow-wrap: break-word;
  hyphens: auto;
  isolation: isolate;
  /* a tinta se espalha um pouco na fibra */
  text-shadow: 0 0 0.07cqw currentColor;

  /* o papel: cada época liga as camadas dela (as imagens saem de tools/papel) */
  > i {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background-size: 100% 100%;
  }
  .grain {
    background-size: 58cqw 58cqw;
    mix-blend-mode: multiply;
  }
  .worn {
    background-size: 46cqw 46cqw;
    opacity: 0.5;
  }
  .age,
  .folds,
  .back {
    mix-blend-mode: multiply;
  }
  .age {
    opacity: 0;
  }
  .back {
    z-index: -1;
    opacity: 0.75;
  }
  &:is([data-era='color'], [data-era='digital'], [data-era='screen']) {
    .grain {
      opacity: 0.55;
    }
    .back {
      opacity: 0.3;
    }
    .folds {
      opacity: 0.7;
    }
    .worn {
      opacity: 0.28;
    }
  }

  p,
  h2,
  h3,
  h4,
  figure,
  dl,
  dd {
    margin: 0;
  }
  header {
    display: grid;
    gap: 0.6cqw;
    text-align: center;
  }
  .name {
    font-family: var(--head);
    font-size: 9cqw;
    line-height: 1;
  }
  .dateline {
    display: flex;
    justify-content: space-between;
    gap: 2cqw;
    padding: 0.6cqw 0;
    border-block: var(--rule);
    font-size: 1.45cqw;
  }
  h2 {
    color: inherit;
    font: 700 6.4cqw/1.02 var(--head);
    letter-spacing: 0;
    text-wrap: balance;
    overflow-wrap: anywhere;
    hyphens: manual;
  }
  .deck {
    font-size: 2.5cqw;
    line-height: 1.25;
    text-wrap: pretty;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 2.4fr) minmax(0, 1fr);
    gap: 2.4cqw;
  }
  .main {
    display: grid;
    align-content: start;
    gap: 1.6cqw;
  }
  .story {
    column-count: 3;
    column-gap: 2cqw;
    column-rule: var(--rule);
    text-align: justify;
  }
  .story p + p {
    text-indent: 1.6cqw;
  }
  /* texto curto ou página sem foto: letra maior, para a folha não ficar vazia */
  .story[data-size='large'] {
    font-size: 1.25em;
  }
  .story[data-size='huge'] {
    column-count: 2;
    font-size: 1.95em;
  }
  figure img {
    display: block;
    width: 100%;
    /* mínimo e máximo, e não altura: ver download em Archive.tsx */
    min-height: 40cqw;
    max-height: 40cqw;
    object-fit: cover;
    object-position: 50% 30%;
  }
  figure[data-whole] img {
    object-fit: contain;
  }
  .frame {
    position: relative;
    overflow: hidden;
  }
  figcaption {
    margin-top: 0.6cqw;
    font-size: 1.35cqw;
  }
  .score {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: center;
    gap: 1.6cqw;
    padding: 1.4cqw 0;
    border-block: var(--rule);
    font-size: 2.6cqw;
    font-weight: 700;
    line-height: 1.1;
    text-align: center;
  }
  .score b {
    font: 700 7cqw/1 var(--head);
    white-space: nowrap;
  }
  aside {
    display: grid;
    align-content: start;
    gap: 1.8cqw;
    font-size: 1.42cqw;
  }
  aside > section + section {
    padding-top: 1.4cqw;
    border-top: var(--rule);
  }
  h3 {
    margin-bottom: 0.7cqw;
    color: var(--spot);
    font: 700 2.3cqw/1.1 var(--head);
    letter-spacing: 0;
  }
  h4 {
    margin-top: 0.8cqw;
    font: 700 1.55cqw/1.2 var(--body);
  }
  dt {
    margin-top: 0.7cqw;
    font-weight: 700;
  }
  .ads {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 1.6cqw;
    margin-top: auto;
  }
  .ads div {
    padding: 1.4cqw;
    border: 0.3cqw double var(--ink);
    text-align: center;
  }
  .ads b {
    display: block;
    margin-bottom: 0.4cqw;
    font: 700 2.3cqw/1.1 var(--head);
  }
  footer {
    padding-top: 0.8cqw;
    border-top: var(--rule);
    font-size: 1.3cqw;
    line-height: 1.35;
    text-align: center;
  }

  /* até 1949: chumbo, letra gótica, colunas estreitas, papel amarelado */
  &[data-era='lead'] {
    background: radial-gradient(120% 90% at 50% 45%, #e6d8b4 45%, #cdb685);
    font-size: 1.6cqw;

    .age {
      opacity: 1;
    }
    .worn {
      opacity: 0.85;
    }

    .name {
      font: 700 10cqw/1 'UnifrakturCook', serif;
    }
    h2,
    .deck,
    h3 {
      text-align: center;
    }
    .frame img {
      filter: grayscale(1) sepia(0.45) contrast(1.3);
    }
  }

  /* 1950 a 1971: manchete gorda, preto no papel cru */
  &[data-era='linotype'] {
    --head: 'Abril Fatface', serif;
    --body: 'Old Standard TT', serif;
    background: linear-gradient(100deg, #ece4cf, #e0d4b6);

    .age {
      opacity: 0.6;
    }
    .worn {
      opacity: 0.7;
    }

    .name {
      padding-bottom: 0.4cqw;
      font-size: 7.6cqw;
      white-space: nowrap;
    }
    h2 {
      font-weight: 400;
      font-size: 7.2cqw;
    }
    .score b,
    h3,
    .ads b {
      font-weight: 400;
    }
    .dateline {
      border-block: 0.35cqw double var(--ink);
    }
    .frame img {
      filter: grayscale(1) contrast(1.35) brightness(1.05);
    }
  }

  /* o ponto da impressão, nas fotos em preto e branco */
  &:is([data-era='lead'], [data-era='linotype'], [data-era='offset']) .frame::after {
    content: '';
    position: absolute;
    inset: 0;
    background: radial-gradient(circle, rgb(20 16 10 / 0.5) 28%, transparent 32%) 0 0 / 0.42cqw 0.42cqw;
    mix-blend-mode: soft-light;
  }

  /* 1972 a 1984: tabloide, letra apertada e uma cor só além do preto */
  &[data-era='offset'] {
    --head: 'Anton', sans-serif;
    --body: 'Roboto Slab', serif;
    --spot: #b3201b;
    background: #e9e4d4;
    font-size: 1.42cqw;

    .age {
      opacity: 0.35;
    }

    .name {
      padding: 1cqw 0 1.2cqw;
      background: var(--spot);
      color: #fbf6e8;
      font-size: 10.5cqw;
      font-weight: 400;
    }
    h2 {
      margin-top: 1.2cqw;
      font-size: 10.4cqw;
      font-weight: 400;
      line-height: 1.04;
      text-transform: uppercase;
    }
    .deck {
      font-weight: 800;
    }
    .score b,
    h3,
    .ads b {
      font-weight: 400;
    }
    .story {
      column-count: 2;
    }
    .frame img {
      filter: grayscale(1) contrast(1.45);
    }
  }

  /* 1985 a 1999: chegou a cor, e ela está em toda parte */
  &[data-era='color'] {
    --head: 'Anton', sans-serif;
    --body: 'PT Serif', serif;
    --spot: #0a4ea2;
    background: #f7f5ee;
    font-size: 1.48cqw;

    header {
      margin: -4cqw -4cqw 0;
      padding: 2.4cqw 4cqw 0.6cqw;
      background: var(--spot);
      color: #fff;
    }
    .name {
      color: #ffd90f;
      font-size: 9.4cqw;
      font-weight: 400;
      font-style: italic;
      text-align: left;
    }
    .motto {
      text-align: left;
    }
    .dateline {
      border: 0;
    }
    h2 {
      font-size: 9cqw;
      font-weight: 400;
      line-height: 1.06;
    }
    .deck {
      padding: 1cqw 1.4cqw;
      background: #ffd90f;
      font-weight: 700;
    }
    .story {
      column-count: 2;
    }
    .frame img {
      filter: saturate(1.5) contrast(1.15);
    }
    .score {
      border: 0;
      padding: 1.4cqw;
      background: var(--spot);
      color: #fff;
    }
    .score b {
      color: #ffd90f;
      font-weight: 400;
    }
    aside > section {
      padding: 1.2cqw;
      border: 0;
      background: #dfeaf7;
    }
    h3,
    .ads b {
      font-weight: 400;
    }
    .ads div {
      border: 0.4cqw solid var(--spot);
      background: #fff;
    }
  }

  /* 2000 a 2012: grade limpa, foto grande, cinza-claro nos boxes */
  &[data-era='digital'] {
    min-height: 126cqw;
    --head: 'Archivo Variable', sans-serif;
    --body: 'PT Serif', serif;
    --spot: #c4161c;
    --rule: 0.1cqw solid #b9b9b9;
    background: #f3f1ea;
    font-size: 1.5cqw;

    .name {
      font-size: 7.4cqw;
      font-weight: 800;
      letter-spacing: -0.03em;
      text-align: left;
    }
    .motto {
      display: none;
    }
    h2 {
      font-size: 6.8cqw;
      font-weight: 800;
      letter-spacing: -0.03em;
    }
    .deck {
      color: #555;
      font-family: var(--head);
    }
    .story {
      column-count: 2;
      text-align: left;
    }
    figure img {
      min-height: 46cqw;
      max-height: 46cqw;
    }
    aside {
      font-family: var(--head);
      font-size: 1.4cqw;
    }
    aside > section {
      padding: 1.4cqw;
      border: 0;
      background: #f0f0ee;
    }
    h4 {
      font-family: var(--head);
    }
    .ads div {
      border: 0;
      background: #dfe8ea;
    }
    .score {
      font-family: var(--head);
    }
  }

  /* de 2013 em diante: foto no alto, muito branco, número gigante */
  &[data-era='screen'] {
    min-height: 126cqw;
    --head: 'Archivo Variable', sans-serif;
    --body: 'Archivo Variable', sans-serif;
    --spot: #0067b1;
    --rule: 0.1cqw solid #d5dade;
    background: #f8f7f3;
    font-size: 1.55cqw;
    line-height: 1.45;

    header {
      grid-template-columns: auto 1fr;
      align-items: end;
    }
    .name {
      font-size: 5cqw;
      font-weight: 900;
      font-stretch: 118%;
      letter-spacing: -0.04em;
      text-align: left;
    }
    .motto {
      display: none;
    }
    .dateline {
      justify-content: end;
      border: 0;
      color: #5b6770;
    }
    h2 {
      font-size: 8.2cqw;
      font-weight: 850;
      font-stretch: 112%;
      letter-spacing: -0.045em;
      line-height: 0.98;
    }
    .deck {
      color: #44505a;
    }
    figure {
      order: -1;
    }
    figure img {
      min-height: 50cqw;
      max-height: 50cqw;
    }
    .story {
      column-count: 2;
      column-rule: 0;
      text-align: left;
    }
    .story p + p {
      margin-top: 1.2cqw;
      text-indent: 0;
    }
    .score {
      border: 0;
    }
    .score b {
      color: var(--spot);
      font-size: 11cqw;
      font-weight: 900;
      letter-spacing: -0.05em;
    }
    .ads div {
      border: 0;
      border-top: var(--rule);
      text-align: left;
    }
  }
`;

const PERIOD = { first: ' do 1º', second: ' do 2º', extra1: ' da prorrogação', extra2: ' da prorrogação' };
const goalText = (g: Goal) =>
  [g.name, g.minute !== null && `${g.minute}'${g.period ? PERIOD[g.period] : ''}`, g.kind === 'penalty' && '(pênalti)', g.kind === 'own' && '(contra)'].filter(Boolean).join(' ');
const eleven = (l: Lineup) => l.players.filter((p) => !p.bench).map((p) => p.name).join(', ') + (l.coach ? `. Técnico: ${l.coach}` : '');
const dayOf = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1).toLocaleDateString('pt-BR', d ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : m ? { month: 'long', year: 'numeric' } : { year: 'numeric' });
};

const LAYERS = [
  ['back', verso],
  ['grain', grao],
  ['worn', falhas],
  ['folds', dobras],
  ['age', idade],
];

type Props = { piece: Pick<History, 'name' | 'deck' | 'text' | 'aside' | 'outlet' | 'photo' | 'date' | 'source'> & { mentions?: Mention[] }; match: Match; sheet: Sheet | null; /** Os nomes de time levam às páginas; na miniatura, não. */ linked?: boolean };

/** A capa de um jornal que nunca existiu, montada com o que a súmula conta. */
const FrontPage = forwardRef<HTMLDivElement, Props>(function FrontPage({ piece, match, sheet, linked }, ref) {
  const paper = paperOf(piece.date || match.date);
  const teams = linked ? [...(piece.mentions ?? []), ...mentionsOf(match)] : [];
  const say = (text: string) => <Linked text={text} mentions={teams} />;
  const notes = piece.aside.split(/\n\s*\n/).map((n) => n.trim().split('\n')).filter(([title]) => title);
  // sem o minuto, os gols do mesmo jogador viram um só: "Saul (5)"
  const times = new Map<string, number>();
  for (const g of inOrder(sheet?.goals ?? []).map(goalText)) times.set(g, (times.get(g) ?? 0) + 1);
  const goals = [...times].map(([g, n]) => (n > 1 ? `${g} (${n})` : g));
  // foto em pé (camisa, taça, retrato) aparece inteira; a deitada enche a largura
  const [whole, setWhole] = useState(false);
  return (
    <Fit ref={ref} lang="pt-BR">
      <Paper data-era={paper.era}>
        <header>
          <div className="name">{paper.name}</div>
          <p className="motto">{paper.motto}</p>
          <div className="dateline">
            <span>{dayOf(piece.date || match.date)}</span>
            <span>Edição comemorativa</span>
          </div>
        </header>
        <h2>{say(piece.name)}</h2>
        {piece.deck && <p className="deck">{say(piece.deck)}</p>}
        <div className="body">
          <div className="main">
            {piece.photo && (
              <figure data-whole={whole || undefined}>
                <div className="frame">
                  <img src={api.mediaUrl(piece.photo)} alt="" onLoad={(e) => setWhole(e.currentTarget.naturalWidth < e.currentTarget.naturalHeight * 1.1)} />
                </div>
                {piece.outlet && <figcaption>{piece.outlet}</figcaption>}
              </figure>
            )}
            <div className="score">
              <span>{say(match.home)}</span>
              <b>{match.homeScore === null ? 'x' : `${match.homeScore} x ${match.awayScore}`}</b>
              <span>{say(match.away)}</span>
            </div>
            <div className="story" data-size={!piece.photo ? 'huge' : piece.text.length < 620 ? 'large' : undefined}>
              {piece.text.split(/\n+/).map((p, i) => (
                <p key={i}>{say(p)}</p>
              ))}
            </div>
          </div>
          <aside>
            <section>
              <h3>{paper.facts}</h3>
              <dl>
                {[
                  ['Competição', [match.competition, sheet?.phase].filter(Boolean).join(', ')],
                  ['Local', match.stadium],
                  ['Gols', goals.join('; ')],
                  ['Pênaltis', sheet?.penHome != null && `${sheet.penHome} a ${sheet.penAway}`],
                  [match.home, sheet && eleven(sheet.home)],
                  [match.away, sheet && eleven(sheet.away)],
                  ['Árbitro', sheet?.referee],
                  ['Público', sheet?.crowd && sheet.crowd.toLocaleString('pt-BR')],
                ].map(
                  ([label, value]) =>
                    value && (
                      <div key={String(label)}>
                        <dt>{say(String(label))}</dt>
                        <dd>{value}</dd>
                      </div>
                    )
                )}
              </dl>
            </section>
            {notes.length > 0 && (
              <section>
                <h3>{paper.notes}</h3>
                {notes.map(([title, ...rest]) => (
                  <div key={title}>
                    <h4>{title}</h4>
                    <p>{say(rest.join(' '))}</p>
                  </div>
                ))}
              </section>
            )}
          </aside>
        </div>
        <div className="ads">
          {paper.ads.map(([title, text]) => (
            <div key={title}>
              <b>{title}</b>
              {text}
            </div>
          ))}
        </div>
        <footer>Jornal fictício, criado pelo Cabide Digital para lembrar este jogo. Os fatos têm fonte; os anúncios são de brincadeira.</footer>
        {LAYERS.map(([name, image]) => (
          <i key={name} className={name} style={{ backgroundImage: `url(${image})` }} aria-hidden />
        ))}
      </Paper>
    </Fit>
  );
});
export default FrontPage;
