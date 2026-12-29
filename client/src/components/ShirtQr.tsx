import { useEffect, useRef } from 'react';
import styled from 'styled-components';
import { encode } from 'uqr';
import type { Shirt } from '@/types';
import { useFeedback } from '@/contexts/FeedbackContext';
import { useT } from '@/contexts/LocaleContext';
import { slug } from '@/utils/format';
import { Button, Modal } from '@/components/ui';

const Dialog = styled(Modal)`
  width: min(400px, calc(100vw - 24px));

  canvas {
    display: block;
    width: 240px;
    margin: 0 auto 14px;
    border-radius: var(--radius);
  }
  p + p {
    margin-top: 0;
  }
  .warning {
    color: var(--ink);
    font-weight: 600;
  }
`;
const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  button {
    flex: 1 1 40%;
  }
`;

/** Endereço impresso: precisa continuar valendo pra sempre. */
const site = (import.meta.env.VITE_PUBLIC_URL || window.location.origin).replace(/\/$/, '');
/** Endereços que só abrem no computador ou na rede de casa. */
const onlyHere = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|\[)|\.local$/.test(new URL(site).hostname);

const WIDTH = 1000;
const QR = 860;
const PRINT_CM = 4;

/** Etiqueta: o código, com o nome da camisa embaixo pra saber de qual é depois de impresso. */
function drawLabel(canvas: HTMLCanvasElement, url: string, name: string, detail: string) {
  // correção "Q": ainda lê com um quarto do código sujo ou amassado
  const { data, size } = encode(url, { ecc: 'Q', border: 0 });
  const cell = Math.floor(QR / size);
  const left = Math.round((WIDTH - cell * size) / 2);
  canvas.width = WIDTH;
  canvas.height = left + cell * size + 220;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000';
  data.forEach((row, y) => row.forEach((dark, x) => dark && ctx.fillRect(left + x * cell, left + y * cell, cell, cell)));
  ctx.textAlign = 'center';
  const family = getComputedStyle(document.body).fontFamily;
  const write = (text: string, weight: number, size: number, y: number) => {
    ctx.font = `${weight} ${size}px ${family}`;
    ctx.fillText(text, WIDTH / 2, y, WIDTH - left * 2);
  };
  write(name, 700, 58, canvas.height - 120);
  write(detail, 450, 42, canvas.height - 56);
}

export function ShirtQr({ shirt, onClose }: { shirt: Shirt; onClose: () => void }) {
  const { t } = useT();
  const { notify } = useFeedback();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const url = `${site}/camisas/${shirt.id}`;
  const detail = [shirt.team, shirt.year].filter(Boolean).join(', ');

  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);
  useEffect(() => {
    let live = true;
    void document.fonts.ready.then(() => live && drawLabel(canvasRef.current!, url, shirt.name, detail));
    return () => {
      live = false;
    };
  }, [url, shirt.name, detail]);

  const png = () => new Promise<Blob>((resolve, reject) => canvasRef.current!.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('png'))), 'image/png'));

  async function copy(what: 'image' | 'link') {
    try {
      // a promessa vai dentro do item: o Safari só aceita copiar na hora do toque
      if (what === 'image') await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]);
      else await navigator.clipboard.writeText(url);
      notify(t(what === 'image' ? 'qr.copied' : 'qr.linkCopied'));
    } catch {
      notify(t('qr.copyFailed'));
    }
  }
  async function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(await png());
    link.download = `qr-${slug(shirt.name)}.png`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
  }
  /** Imprime só a etiqueta, num tamanho que cabe numa tag de roupa. */
  function print() {
    const frame = document.createElement('iframe');
    frame.style.cssText = 'position:fixed;width:0;height:0;border:0';
    frame.srcdoc = `<style>@page{margin:1cm}body{margin:0}img{width:${PRINT_CM}cm}</style><img src="${canvasRef.current!.toDataURL()}">`;
    frame.onload = () => {
      const page = frame.contentWindow!;
      page.onafterprint = () => frame.remove();
      page.focus();
      page.print();
    };
    document.body.append(frame);
  }

  return (
    <Dialog ref={dialogRef} onClose={onClose} aria-labelledby="qr-title">
      <h2 id="qr-title">{t('qr.title')}</h2>
      <p>{t('qr.help')}</p>
      <canvas ref={canvasRef} role="img" aria-label={t('qr.alt', { name: shirt.name })} />
      {onlyHere && <p className="warning">{t('qr.onlyHere')}</p>}
      {shirt.visibility !== 'public' && <p>{t(shirt.visibility === 'friends' ? 'qr.friends' : 'qr.private')}</p>}
      <Row>
        <Button $variant="solid" onClick={() => copy('image')}>
          {t('qr.copy')}
        </Button>
        <Button onClick={print}>{t('qr.print')}</Button>
        <Button onClick={download}>{t('qr.download')}</Button>
        <Button onClick={() => copy('link')}>{t('qr.copyLink')}</Button>
        <Button $variant="quiet" onClick={() => dialogRef.current?.close()}>
          {t('common.close')}
        </Button>
      </Row>
    </Dialog>
  );
}
