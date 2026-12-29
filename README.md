# Cabide Digital

Catálogo de coleção de camisas de futebol, com feed, amigos, mensagens e camisas à venda ou para troca.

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
| ambos  | `npm run lint`  | Checagem de tipos                                                 |
| ambos  | `npm run build` | Build de produção                                                 |

## Como funciona

- **Fotos:** ficam em `server/uploads/`, em WebP, com uma versão grande e uma miniatura. As listas só
  carregam miniaturas. Fotos enviadas e nunca usadas são apagadas depois de 24 horas. Para usar S3 ou
  R2, basta trocar `server/src/lib/storage.ts`. **Faça backup dessa pasta junto com o banco.**
- **Visibilidade:** cada camisa é pública, só para amigos ou privada. A regra fica em `visibleTo`
  (`server/src/models/Shirt.ts`), e toda leitura de camisa de outra pessoa deve passar por ela.
- **Erros:** o Express 5 encaminha qualquer falha para `server/src/lib/errors.ts`. As respostas de erro
  trazem um `code`, que o client traduz.
- **Idiomas:** português, inglês e espanhol. O português é a referência: uma chave que falte nos outros
  idiomas não compila.

## Limitações conhecidas

- Os arquivos de foto têm endereço aleatório, mas não exigem login: quem tiver o link direto de uma foto
  consegue abri-la, mesmo que a camisa seja privada.
- Sem verificação de e-mail nem recuperação de senha.
- O token de login fica no `localStorage`.
- As mensagens chegam por consulta periódica, não em tempo real.
- A raridade é estimada só pelo ano.
- O visualizador 3D ainda é a versão inicial.
