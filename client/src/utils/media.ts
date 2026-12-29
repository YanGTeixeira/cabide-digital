/** O que dá pra tocar dentro da página; o resto vira um link comum. */
export interface Player {
  site: string;
  /** Endereço do quadro; só é carregado quando a pessoa pede. */
  embed: string;
  thumb: string | null;
  tall: boolean;
  /** Arquivo de vídeo direto, sem site no meio. */
  file: boolean;
}

export function parseUrl(value: string) {
  try {
    const url = new URL(value.trim());
    return /^https?:$/.test(url.protocol) && url.hostname.includes('.') ? url : null;
  } catch {
    return null;
  }
}

/** "1m30s", "90s" ou "90" em segundos. */
function seconds(value: string | null) {
  const [, h, m, s] = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/.exec(value ?? '') ?? [];
  return +(h ?? 0) * 3600 + +(m ?? 0) * 60 + +(s ?? 0);
}

export function playerOf(link: string): Player | null {
  const url = parseUrl(link);
  if (!url) return null;
  const host = url.hostname.replace(/^(www|m|music)\./, '');
  const path = url.pathname;
  if (host === 'youtu.be' || host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const [, kind, short] = /^\/(?:(shorts|live|embed|v)\/)?([\w-]{11})(?:\/|$)/.exec(path) ?? [];
    const id = url.searchParams.get('v') ?? (kind || host === 'youtu.be' ? short : null);
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    const start = seconds(url.searchParams.get('t') ?? url.searchParams.get('start'));
    return { site: 'YouTube', embed: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0${start ? `&start=${start}` : ''}`, thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, tall: kind === 'shorts', file: false };
  }
  const vimeo = /^(?:player\.)?vimeo\.com$/.test(host) && /\/(\d{6,})(?:\/(\w+))?/.exec(path);
  if (vimeo) return { site: 'Vimeo', embed: `https://player.vimeo.com/video/${vimeo[1]}?autoplay=1${vimeo[2] ? `&h=${vimeo[2]}` : ''}`, thumb: null, tall: false, file: false };
  const insta = host === 'instagram.com' && /\/(p|reel|tv)\/([\w-]+)/.exec(path);
  if (insta) return { site: 'Instagram', embed: `https://www.instagram.com/${insta[1]}/${insta[2]}/embed`, thumb: null, tall: true, file: false };
  const tiktok = host === 'tiktok.com' && /\/video\/(\d+)/.exec(path);
  if (tiktok) return { site: 'TikTok', embed: `https://www.tiktok.com/embed/v2/${tiktok[1]}`, thumb: null, tall: true, file: false };
  if (/\.(mp4|webm|ogv|mov)$/i.test(path)) return { site: host, embed: url.href, thumb: null, tall: false, file: true };
  return null;
}
export const siteOf = (link: string) => parseUrl(link)?.hostname.replace(/^www\./, '') ?? link;
