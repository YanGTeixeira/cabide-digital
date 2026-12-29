# Cabide Digital

Catálogo de coleção de camisas de futebol, com comunidade, amigos, mensagens e camisas à venda ou para troca.

```
server/   API em Express + MongoDB (Mongoose), login por JWT
client/   App em React + TypeScript + styled-components (Vite)
```

## Rodar localmente

Você precisa de Node 22+ e de um MongoDB (local ou no [Atlas](https://www.mongodb.com/atlas)).

**API**, em um terminal:

```bash
cd server
cp .env.example .env    # preencha o JWT_SECRET
npm install
npm run dev             # http://localhost:4000
```

**App**, em outro terminal:

```bash
cd client
npm install
npm run dev             # http://localhost:5173
```

O Vite encaminha `/api` e `/uploads` para a porta 4000, então o client não precisa de `.env`.

### Dados de demonstração (opcional)

`npm run seed`, dentro de `server/`, cria três contas com camisas: `marina@example.com`,
`pedro@example.com` e `julia@example.com`, todas com a senha `cabide123`. Como a senha é pública,
o comando não roda com `NODE_ENV=production`.

## Comandos

| Onde   | Comando         | O que faz                                                         |
|--------|-----------------|-------------------------------------------------------------------|
| server | `npm test`      | Testes da API, com MongoDB em memória (não toca nos seus dados)   |
| server | `npm run backup` | Guarda banco, fotos e 3D num arquivo só (veja abaixo)               |
| ambos  | `npm run lint`  | Checagem de tipos                                                 |
| ambos  | `npm run build` | Build de produção                                                 |

## Backup

```bash
cd server
npm run backup                       # grava em server/backups/
npm run backup -- /caminho/da/pasta  # grava em outro lugar, como um HD externo
npm run restore -- arquivo.tar.gz    # devolve tudo num banco e em pastas vazias
```

O arquivo tem dados pessoais: guarde em lugar privado e, de preferência, fora deste computador. O `.env`
não entra. Quem restaura noutra máquina cria um novo.

## No ar

`tools/no-ar/cabide.sh ligar` põe uma cópia no ar a partir deste computador, e `render.yaml` com `tools/no-ar/nuvem.sh` hospeda de
graça: veja [tools/no-ar](tools/no-ar/README.md). Para um servidor próprio, `tools/servidor` instala tudo num Ubuntu limpo, com backup
diário: veja [tools/servidor](tools/servidor/README.md). Em produção a API entrega também o site
(`server/src/lib/site.ts`), e recusa subir com um `JWT_SECRET` fraco.

## Como funciona

- **Fotos:** ficam em `server/uploads/`, em WebP, com uma versão grande e uma miniatura. As listas só
  carregam miniaturas. Fotos enviadas e nunca usadas são apagadas depois de 24 horas. Com
  `STORAGE=mongo` elas moram no banco e a pasta vira cache (`server/src/lib/storage.ts`). O `npm run backup` inclui os
  dois casos.
- **Visibilidade:** cada camisa ou sala é pública, só para amigos ou privada. A regra fica em `visibleTo`
  (`server/src/models/Shirt.ts`), e toda leitura de coisa de outra pessoa deve passar por ela.
- **Ficha da camisa:** assinaturas, jogos, procedência e valores são opcionais. Procedência, valores e
  certificados têm privacidade própria (`toDetail`, em `Shirt.ts`), começam em "Só eu" e nunca abrem mais do
  que a camisa.
- **Pontos no 3D:** o dono marca assinaturas, patches e detalhes direto na camisa. A assinatura traçada por
  cima da tinta vira animação: a tinta da foto some e é revelada de novo na ordem do traço
  (`client/src/three/signature.ts`). Trocar a foto daquele lado apaga o traço, porque a tinta muda de lugar.
- **Salas do museu:** cada sala é um salão para andar, com as camisas em ordem nas duas paredes
  (`server/src/routes/rooms.ts`, `client/src/three/museum.ts`). Cada camisa guarda ali a plaquinha, a história,
  fotos e links de vídeo. Uma sala nunca abre uma camisa mais reservada do que ela.
- **Patrocinadores:** os nomes vêm do campo da ficha, separados por vírgula, e se juntam sem ligar para acento ou
  maiúscula (`server/src/routes/sponsors.ts`). `Sponsor` guarda só a história que cada colecionador conta. Visitantes
  veem um patrocinador apenas se puderem ver alguma camisa dele.
- **Linha do tempo:** `client/src/pages/TimelinePage.tsx`, montada no navegador com as camisas que quem olha pode ver,
  um time por vez.
- **Página do time** (`/times/avai`): sala de troféus, ídolos, escudos, fabricantes, patrocinadores e as camisas de todos os colecionadores. Taças, ídolos e escudos são `History`: qualquer pessoa propõe, com fonte, e quem administra aprova (`npm run admin -- email@da.conta`). O escudo da época aparece em cada ano da linha do tempo.
- **Camisas procuradas:** cada pessoa tem uma lista (`Wish`), fora de `shirts` para não entrar em contagem, 3D nem salas. Quando a lista é pública, `/pessoas/:id/procuradas` abre sem login e tem cartão próprio no WhatsApp; "Eu tenho esta" abre a conversa com a mensagem escrita.
- **Comunidade:** `server/src/routes/feed.ts` junta camisas, salas, procuradas e publicações (`Post`: texto, até 4 fotos e uma camisa) pelo `_id`, que também é o cursor. Cada coisa segue a visibilidade de quem a criou. O agrupamento de várias camisas seguidas num cartão só é feito na tela (`groupFeed`). Curtidas e comentários valem para camisas e publicações.
- **Jogos históricos:** a súmula (`Match.sheet`) é uma parte opcional do jogo. Qualquer pessoa propõe, com fonte, e um administrador aprova; aprovada, aparece na página do jogo e na dos dois times.
- **Acervo:** recortes de jornal, fotos e documentos (`History`, tipo `archive`), com data, crédito, transcrição e fonte. Seguem o mesmo caminho de proposta e aprovação e podem apontar para um jogo: aparecem na página do time, na linha do tempo e na do jogo (`client/src/components/Archive.tsx`).
- **Estádios:** cada um guarda a própria linha do tempo (`History.works`: ano, título, texto e fonte). Os que têm fotos conhecidas ganham uma maquete em 3D, que muda conforme o ano escolhido (`client/src/three/stadium.ts`, ligada ao nome em `client/src/utils/stadiums.ts`). Onde falta planta, a medida vem das fotos, e a página avisa que é aproximada.
- **A história em capítulos:** textos longos com anos, foto e fonte (`History`, tipo `chapter`), no alto da página do time.
- **Capas comemorativas:** jornais fictícios que o site monta com a súmula de um jogo (peça do acervo com `medium: edition`). O nome, o papel, a letra e os anúncios mudam com a época (`client/src/utils/papers.ts` e `client/src/components/FrontPage.tsx`; as texturas do papel saem de `tools/papel/papel.py`), e a folha sempre avisa que o jornal não existe. Nenhuma imita um jornal de verdade nem traz frase inventada na boca de alguém.
- **Avisos:** `server/src/lib/notices.ts` cria e confere os avisos (`Notice`): curtida, comentário, amizade aceita e os dois lados de uma camisa procurada. Quem pode ver é decidido de novo a cada leitura, então o que ficou privado ou foi desfeito some sozinho. Somem do banco depois de 180 dias.
- **Negociações:** troca, compra ou troca com volta em dinheiro (`Deal`). Cada contraproposta é uma rodada nova, e o aceite reserva as camisas (`Shirt.deal`). A ordem das etapas (conferência por foto com código, pagamento, envio, recebimento) está só em `stepsOf`, em `server/src/lib/deals.ts`: a rota confere e a tela mostra. No fim, `settle` passa as camisas para a outra coleção com ficha, fotos e 3D, sem o que era particular do antigo dono. O pagamento ainda é combinado por fora: cada lado só marca que pagou ou recebeu.
  A privacidade é da lista inteira (`wishVisibility`, em `User`), e o valor máximo só o dono recebe. "Consegui!" abre o
  cadastro preenchido e tira a camisa da lista depois de salvar.
- **Imagem para stories:** feita no navegador (`client/src/three/poster.ts` e `client/src/utils/poster.ts`), sem
  passar pelo servidor. O dono sempre tem o botão; visitantes, só se ele liberar (`shareable`) e a camisa for pública.
- **Vídeo para stories:** para camisas com 3D, também feito no navegador e sem som. `client/src/three/film.ts` é o
  roteiro (a camisa sai da moldura, gira e, se houver assinatura traçada, o autógrafo é refeito) e
  `client/src/utils/record.ts` grava quadro a quadro em MP4 (H.264, 1080×1920, 30 qps) com WebCodecs, pelo `mediabunny`.
  Gravar e compartilhar exigem HTTPS ou `localhost`.
- **Sem login:** dá para ver tudo que é público: comunidade, times, jornais, jogos, salas, camisas e perfis. As rotas de
  leitura usam `openToRead` (`server/src/middleware/auth.ts`), que só pede conta para escrever; o que é de cada um
  (coleção, mensagens, negociações, avisos) continua pedindo. No client, a lista do que pede conta é `PERSONAL`, em
  `client/src/App.tsx`. Rota nova aberta precisa entrar em `server/tests/visitor.test.ts`, que procura vazamento.
- **Prévia do link:** em produção, o servidor põe título, resumo e imagem na página de cada camisa e sala pública
  (`server/src/lib/preview.ts`), para o cartão do WhatsApp e afins. O endereço vem do próprio pedido, ou de
  `PUBLIC_URL`. Coisa reservada recebe a página comum.
- **Ver como visitante:** o client manda o cabeçalho `X-View-As` e o servidor responde como responderia a um
  estranho ou a um amigo. Só vale para leitura e nunca abre nada de outra pessoa.
- **QR Code:** cada camisa tem o seu, com o endereço `/camisas/<id>`. Como ele vai impresso, essa rota não pode
  mudar. Em produção, defina `VITE_PUBLIC_URL` no client.
- **Jogos:** são de todos. Mandante, visitante e data identificam o jogo, e só quem cadastrou corrige.
- **Contas:** trocar a senha derruba os outros logins (`session`, em `User.ts`). Apagar a conta leva tudo que é dela
  (`server/src/lib/account.ts`): quem criar uma coleção nova com dados de alguém precisa incluí-la ali.
- **Senha esquecida:** cada conta tem um código de recuperação, mostrado uma vez; o banco só guarda o resumo dele
  (`server/src/lib/recovery.ts`). Usar o código troca a senha e gera o próximo.
- **Bloqueio:** entra em `visibleTo`, então vale para toda leitura que passa por ali. Quem criar uma lista de pessoas,
  comentários ou avisos por fora precisa usar `blockedIdsOf` (`server/src/models/Block.ts`).
- **Denúncias:** quem administra resolve em `/denuncias`. Comentário, mensagem e publicação são apagados; camisa e sala
  só ficam privadas.
- **Limites:** ficam em `server/src/lib/limits.ts`. Atrás de um proxy, defina `CLIENT_IP_HEADER`, senão todo mundo
  parece vir do mesmo endereço.
- **Erros:** o Express 5 encaminha qualquer falha para `server/src/lib/errors.ts`. As respostas de erro
  trazem um `code`, que o client traduz.
- **Idiomas:** português, inglês e espanhol. O português é a referência: uma chave que falte nos outros
  idiomas não compila.

## Limitações conhecidas

- Os arquivos de foto têm endereço aleatório, mas não exigem login: quem tiver o link direto de uma foto
  consegue abri-la, mesmo que a camisa seja privada.
- Sem verificação de e-mail. Quem perde a senha e o código de recuperação pede uma provisória (`npm run password -- email`).
- O token de login fica no `localStorage`.
- As mensagens chegam por consulta periódica, não em tempo real.
- A raridade é estimada só pelo ano.

### Taças em 3D

As taças ficam em `client/src/three/cup.ts`. As que têm foto conhecida são réplicas, ligadas à competição e ao ano em `client/src/utils/cups.ts`; as outras usam uma taça ilustrativa. Depois de mudar um modelo, abra `/tools/tacas.html` no servidor de desenvolvimento e baixe de novo as fotos para `client/public/tacas`.
