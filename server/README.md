# Cabide — Server

API em Express + MongoDB (Mongoose) que dá suporte ao app Cabide: contas de usuário
(JWT), CRUD de camisas escopado por dono, e um feed paginado entre todos os usuários.

## Rodando localmente

1. Tenha um MongoDB acessível — local (`mongod` rodando em `localhost:27017`) ou um
   cluster no [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Copie o arquivo de ambiente e ajuste:
   ```bash
   cp .env.example .env
   # edite MONGODB_URI e JWT_SECRET no .env
   ```
3. Instale e rode:
   ```bash
   npm install
   npm run dev
   ```
   A API sobe em `http://localhost:4000` (ou a porta que você definir em `PORT`).

Na primeira vez que rodar com o banco **totalmente vazio**, o servidor cria
automaticamente 3 usuários de exemplo (senha `cabide123`) com algumas camisas, só
pra o feed não nascer vazio. Isso só acontece uma vez — se você já tem qualquer
usuário no banco, nada é criado.

## Endpoints

| Método | Rota                     | Auth | Descrição                                   |
|--------|---------------------------|------|----------------------------------------------|
| POST   | `/api/auth/register`      | não  | Cria conta, devolve `{ token, user }`        |
| POST   | `/api/auth/login`         | não  | Login, devolve `{ token, user }`             |
| GET    | `/api/auth/me`            | sim  | Usuário logado atual                          |
| PUT    | `/api/profile`            | sim  | Atualiza nome/idade/local/bio/times/avatar    |
| GET    | `/api/shirts`             | sim  | Lista as camisas do usuário logado            |
| POST   | `/api/shirts`              | sim  | Cria uma camisa                               |
| PUT    | `/api/shirts/:id`          | sim  | Edita uma camisa (só se for do dono)          |
| DELETE | `/api/shirts/:id`          | sim  | Remove uma camisa (só se for do dono)         |
| POST   | `/api/shirts/:id/favorite` | sim  | Alterna favorito pessoal (afeta XP do dono)   |
| GET    | `/api/feed?cursor=`        | sim  | Feed paginado entre **todos** os usuários     |
| POST   | `/api/feed/:id/like`       | sim  | Alterna curtida social num post de qualquer um|

Todas as rotas autenticadas esperam o header `Authorization: Bearer <token>`.

## Sobre fotos

As fotos são recebidas já comprimidas como base64 (data URL) pelo cliente e salvas
direto nos documentos do MongoDB. Funciona bem pra uso pessoal/local, mas não
escala pra produção com muitos usuários — o próximo passo natural é subir as
imagens pra um storage de objetos (S3, Cloudflare R2 etc.) e salvar só a URL.
