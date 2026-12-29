# 3D feito a partir das fotos

Com `MODEL3D=on` no `server/.env`, o servidor gera o modelo sozinho quando uma camisa é cadastrada ou tem fotos trocadas, uma por vez. Para gerar na mão as que faltam:

```
cd server
npm run 3d            # todas as que não têm modelo
npm run 3d -- <id>    # só essas, mesmo que já tenham
```

## Instalação

1. `pip install -r tools/3d/requirements.txt` (Python 3.10 ou mais novo).
2. Baixar `BiRefNet-general-bb_swin_v1_tiny-epoch_232.onnx` (224 MB, publicado nas *releases* do projeto `rembg`) para `tools/3d/models/`.

O recorte leva uns 15 segundos por foto e chega a usar 6 GB de memória. O resto leva de 10 a 30 segundos por camisa.

## Etapas

Cada camisa tem uma pasta em `trabalho/<id>/`, que não vai para o git. Pode ser apagada: ela é refeita na próxima geração, mas as golas ajustadas se perdem.

| Script | O que faz |
| --- | --- |
| `recorte.py` | Tira o fundo da frente e das costas e deixa a camisa com 1000 px de altura. |
| `detalhe.py` | Localiza as outras fotos na camisa e transfere o detalhe fino delas. Só usa a parte que casa de verdade. Fotos muito de perto são achadas em escala menor ou por outra foto que já casou; molduras repetidas são ignoradas. |
| `pontos.py` | Acha gola, ombros, mangas e barra e monta o molde. Lê `ajustes.json`, se houver. |
| `bake2.py` | Estica as fotos no molde e grava texturas e `shape.json` em `out/`. |

O servidor copia `out/` para `server/uploads/3d/<id>/`.

## Quando sai torto

A gola é o ponto mais frágil, principalmente com cabide ou manequim aparecendo. No site, o botão "Ajustar gola" grava os pontos em `ajustes.json` e refaz o modelo. Outros marcos podem ser corrigidos à mão nesse arquivo, em pixels de `f.webp` e `b.webp`:

```json
{ "f": { "neck": [[338, 42], [336, 86]], "L": { "S": [125, 235] } }, "b": { "mangas": "R" } }
```

`S` é a ponta do ombro, `Co` e `Ci` os cantos do punho, `H` o canto da barra. `L` é a esquerda da foto. `mangas` diz quais mangas da foto aproveitar. `completo` substitui tudo, como foi feito no Casaco 2013.

Sem foto das costas, o modelo usa só o tecido da camisa e o site avisa isso na tela.

`camisas.py` guarda a marcação manual das primeiras camisas.
