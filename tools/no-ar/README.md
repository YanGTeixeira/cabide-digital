# Cabide no ar

Duas formas, as duas sem custo. A primeira serve para testes rápidos; a segunda fica no ar sem depender do seu computador.

## 1. A partir deste computador

```bash
tools/no-ar/cabide.sh ligar       # mostra o endereço público
tools/no-ar/cabide.sh link        # mostra de novo
tools/no-ar/cabide.sh atualizar   # publica o código atual, sem trocar o endereço
tools/no-ar/cabide.sh desligar
tools/no-ar/cabide.sh backup
tools/no-ar/cabide.sh senha fulano@exemplo.com   # senha provisória para quem esqueceu
```

- O endereço é da Cloudflare (`https://….trycloudflare.com`), com HTTPS, sem conta e sem domínio. **Ele muda a cada `ligar`**, então não imprima QR Code com ele.
- Só funciona com o computador ligado e acordado.
- Tudo fica em `~/cabide-no-ar/`: configuração, fotos, recortes do 3D e registros. O banco é `cabide_no_ar`. O sistema de desenvolvimento usa outro banco e outra pasta: mexer num não afeta o outro.
- O 3D das camisas é gerado neste computador.

Para montar do zero em outra máquina: crie `~/cabide-no-ar/.env` (veja `server/.env.example`; use `NODE_ENV=production`, `HOST=127.0.0.1` e um `JWT_SECRET` novo) e baixe o [cloudflared](https://github.com/cloudflare/cloudflared/releases) para `~/cabide-no-ar/cloudflared`.

## 2. Render + MongoDB Atlas

O Render apaga o disco a cada reinício, então as fotos e os modelos 3D ficam dentro do banco (`STORAGE=mongo`). A receita está em `render.yaml`.

1. **Atlas** (mongodb.com/atlas): crie um cluster *Free* em AWS, `us-east-1`. Crie um usuário do banco. Em *Network Access*, libere `0.0.0.0/0` (o Render gratuito não tem endereço fixo), com uma senha longa. Copie a conexão e ponha o nome do banco no fim: `mongodb+srv://…/cabide`.
2. **Dados**: leve a sua conta, com camisas, salas, fotos e 3D:

   ```bash
   cd server
   DOTENV_CONFIG_PATH=~/cabide-no-ar/.env DESTINO_URI='mongodb+srv://…/cabide' npm run publish-data -- seu@email.com
   ```

   As outras contas não vão. Quem quiser, cria a sua.
3. **Render** (render.com): entre com o GitHub, *New > Blueprint*, escolha este repositório e cole a conexão em `MONGODB_URI`. Não cadastre cartão: sem ele, passar do limite pausa o site em vez de cobrar.
4. **3D**: o plano gratuito não tem memória para gerar os modelos. Este computador faz isso, quando estiver ligado:

   ```bash
   cd server
   MONGODB_URI='mongodb+srv://…/cabide' STORAGE=mongo UPLOAD_DIR=~/cabide-nuvem/fotos MODEL3D_WORK=~/cabide-nuvem/trabalho npm run 3d -- --vigiar
   ```

   Enquanto isso a camisa aparece com o 3D genérico e o aviso "na fila". O botão "Ajustar gola" não aparece nessa forma.

Limites dos planos gratuitos, vistos em dezembro de 2026: o site dorme depois de 15 minutos sem visitas e leva cerca de 1 minuto para acordar; 5 GB de tráfego por mês no Render; 0,5 GB de espaço no Atlas.
