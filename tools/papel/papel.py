"""Gera as texturas das capas (client/src/assets/papel). Uso: python3 tools/papel/papel.py  — precisa de numpy, scipy e Pillow."""
import pathlib
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as blur

OUT = pathlib.Path(__file__).parents[2] / 'client/src/assets/papel'
rng = np.random.default_rng(1923)


def noise(shape, sigma, wrap=True):
    n = blur(rng.standard_normal(shape), sigma, mode='wrap' if wrap else 'reflect')
    return (n - n.mean()) / n.std()


def save(name, rgb, alpha, quality):
    a = np.clip(alpha, 0, 1)
    img = np.dstack([np.broadcast_to(np.array(rgb, float), (*a.shape, 3)), a * 255]).astype('uint8')
    Image.fromarray(img, 'RGBA').save(OUT / f'{name}.webp', quality=quality, alpha_quality=quality, method=6)


# grão: fibras curtas em várias direções e a trama da prensa; repete sem emenda
S = (640, 640)
fibre = sum(noise(S, s) for s in [(0.6, 3), (3, 0.6), (0.7, 1.8), (1.8, 0.7)]) / 2
grain = 0.10 + 0.05 * fibre + 0.045 * noise(S, 0.6) + 0.022 * noise(S, 14)
specks = np.clip(noise(S, 0.9) - 3.1, 0, 1) * 0.9  # cisco escuro da polpa reciclada
save('grao', (62, 48, 28), grain + specks, 45)

# tinta falhada: pontos da cor do papel, que só aparecem em cima do que está impresso
worn = np.clip(noise(S, 0.75) - 1.45 + 0.55 * noise(S, 18), 0, 1) * 0.9
save('falhas', (238, 230, 208), worn, 45)

# folha gasta: dobras, bordas queimadas, manchas e o verso aparecendo; cobre a página inteira
H, W = 1120, 800
y, x = np.mgrid[0:H, 0:W].astype(float)
edge = np.minimum.reduce([x, W - x, y, H - y]) + 14 * noise((H, W), 22, False) + 4 * noise((H, W), 4, False)
age = 0.42 * np.exp(-np.clip(edge, 0, None) / 26) + 0.16 * np.exp(-np.clip(edge, 0, None) / 110)
age += 0.05 * np.clip(noise((H, W), 60, False), 0, None)
for _ in range(70):  # pintas de ferrugem
    cx, cy, r = rng.uniform(0, W), rng.uniform(0, H), rng.uniform(1.2, 5)
    age += rng.uniform(0.08, 0.3) * np.exp(-(((x - cx) ** 2 + (y - cy) ** 2) / (2 * r * r)))
d = np.hypot(x - W * 0.83, y - H * 0.80) + 5 * noise((H, W), 30, False)  # marca de copo
age += 0.13 * np.exp(-((d - 74) / 3.2) ** 2) + 0.03 * (d < 74)
save('idade', (104, 66, 22), age, 55)

crease = np.zeros((H, W))
for pos, axis, wide in [(H * 0.5, y, 1.0), (W * 0.5, x, 0.7)]:
    at = axis - pos - 2.2 * blur(rng.standard_normal((H, W)), 40) * 40
    rough = np.clip(0.75 + 0.35 * noise((H, W), 3, False), 0, 1.3)
    crease += wide * rough * (0.34 * np.exp(-((at / 1.3) ** 2)) + 0.13 * np.exp(-np.clip(at, 0, None) / 20) * (at > 0))
save('dobras', (52, 38, 20), crease, 55)

back = np.zeros((H, W))  # o verso: linhas de texto ao contrário, desfocadas
for col in range(4):
    left, line = 40 + col * 184, 150
    while line < H - 60:
        if rng.random() < 0.06:
            line += 26
        back[line : line + 5, left : left + int(168 * (1 if rng.random() > 0.15 else rng.uniform(0.3, 0.9)))] = 1
        line += 12
back[60:112, 90:700] = 1
back = blur(back * np.clip(0.6 + 0.5 * noise((H, W), 2.5, False), 0, 1), 1.8)
save('verso', (40, 34, 26), back * 0.16, 45)
