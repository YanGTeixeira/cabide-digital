# Cabide

App completo pra catalogar coleção de camisas — contas de usuário reais, banco
MongoDB, e um Feed com publicações entre todas as contas cadastradas (scroll
infinito). Sem dados mockados: tudo que aparece na tela vem do banco.

```
cabide/
  server/   API em Express + MongoDB (Mongoose) + autenticação JWT
  client/   App em React + TypeScript + styled-components
```

## Passo a passo pra rodar local

Você vai precisar de dois terminais abertos (um pro server, um pro client) e de
um MongoDB acessível.

### 1. Banco de dados

Use um MongoDB local (`mongod` rodando em `localhost:27017`) ou crie um cluster
grátis no [MongoDB Atlas](https://www.mongodb.com/atlas) e pegue a connection
string de lá.

### 2. Backend

```bash
cd server
cp .env.example .env
# abra o .env e ajuste MONGODB_URI (e troque o JWT_SECRET por algo aleatório)
npm install
npm run dev
```

A API sobe em `http://localhost:4000`.

Na primeira vez, com o banco **vazio**, o servidor cria automaticamente 3 contas
de exemplo (senha `cabide123`) com algumas camisas — só pra o Feed não nascer
vazio. Depois disso, tudo que existir no Feed é real: as contas que você e
outras pessoas criarem.

### 3. Frontend

Em outro terminal:

```bash
cd client
cp .env.example .env
# ajuste VITE_API_URL se o backend não estiver em localhost:4000
npm install
npm run dev
```

Abre em `http://localhost:5173`.

## O que já é real (sem mock)

- **Contas de usuário**: cadastro/login de verdade, com senha criptografada
  (bcrypt) e sessão via JWT.
- **Feed**: mostra as camisas de **todas** as contas do banco, com paginação
  por cursor pra scroll infinito de verdade.
- **Curtidas do feed**: sociais, entre contas diferentes — separadas do
  "favorito" pessoal (que é o que conta pra XP/nível de cada um).
- **Dados isolados por conta**: cada usuário só edita/apaga as próprias
  camisas; a API confere isso no servidor, não só na tela.

## O que ainda é simplificado (próximos passos naturais)

- **Fotos em base64 no MongoDB**: funciona bem pra uso pessoal, mas não
  escala. Trocar por upload pra um storage de objetos (S3, Cloudflare R2) e
  salvar só a URL é o próximo passo óbvio.
- **Comentários**: o botão existe no Feed mas ainda não é funcional.
- **JWT em localStorage**: simples e funciona bem localmente; pra produção
  real, vale considerar cookies httpOnly pra reduzir superfície de ataque XSS.
- **Sem verificação de e-mail** nem recuperação de senha.
- **Raridade** ainda é uma heurística por ano — o documento original do
  produto propõe algo baseado em oferta/demanda entre usuários, que só faz
  sentido com uma base maior de dados reais.

## Stack

- **Server**: Node.js, Express, MongoDB/Mongoose, JWT, bcrypt, TypeScript
- **Client**: React 18, TypeScript, styled-components, Vite, three.js (visualizador 3D)
