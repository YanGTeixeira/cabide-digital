# Cabide no ar

Duas formas, as duas sem custo. A primeira serve para testes rápidos; a segunda fica no ar sem depender do seu computador. Para um servidor próprio, alugado ou o gratuito da Oracle, veja [tools/servidor](../servidor/README.md).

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

1. **Atlas** ([mongodb.com/atlas](https://www.mongodb.com/atlas)): crie um cluster *Free* em AWS, `us-east-1`. Crie o usuário do banco com a senha gerada pelo próprio Atlas (só letras e números, para não quebrar a conexão). Em *Network Access*, libere `0.0.0.0/0`, porque o Render gratuito não tem endereço fixo. Em *Connect > Drivers*, copie a conexão e troque `<db_password>` pela senha.
2. **Ligar este computador ao banco**: o comando pede a conexão sem mostrá-la e a guarda em `~/cabide-nuvem/.env`.

   ```bash
   tools/no-ar/nuvem.sh conectar
   ```
3. **Dados**: leva a sua conta, com camisas, salas, procuradas, patrocínios, história dos times, fotos e 3D. As outras contas não vão: quem quiser, cria a sua.

   ```bash
   tools/no-ar/nuvem.sh levar seu@email.com
   ```

   Se cair no meio, rode de novo. A partir daqui o que vale é o banco do Atlas: o que for mudado na versão deste computador não vai junto.
4. **Render**: rode `tools/no-ar/nuvem.sh copiar`, que põe a conexão na área de transferência. Abra [a receita deste repositório](https://render.com/deploy?repo=https://github.com/YanGTeixeira/cabide-digital), entre com o GitHub e cole em `MONGODB_URI`. Não cadastre cartão: sem ele, passar do limite pausa o site em vez de cobrar.
5. **Conferir**: `tools/no-ar/nuvem.sh conferir https://cabide-digital.onrender.com` (o Render mostra o endereço certo).

No dia a dia:

- **Publicar mudanças**: cada `git push` na `main` publica sozinho.
- **3D**: o plano gratuito não tem memória para gerar os modelos. Este computador faz isso com `tools/no-ar/nuvem.sh 3d ligar`. Enquanto isso a camisa aparece com o 3D genérico e o aviso "na fila". O botão "Ajustar gola" não aparece nessa forma.
- **Backup**: `tools/no-ar/nuvem.sh backup`, em `~/cabide-nuvem/backups`. O Atlas gratuito não faz backup.
- **Senha esquecida**: `tools/no-ar/nuvem.sh senha fulano@exemplo.com`.

Limites dos planos gratuitos, vistos em dezembro de 2026: o site dorme depois de 15 minutos sem visitas e leva cerca de 1 minuto para acordar; 5 GB de tráfego por mês no Render; 0,5 GB de espaço no Atlas. No ensaio, o site funcionou com 512 MB de memória, o tamanho do plano gratuito; as 53 camisas ocuparam 190 MB do banco.
