export type ShirtStatus = 'colecao' | 'venda' | 'troca';
export type Visibility = 'public' | 'friends' | 'private';
export type Edition = '' | 'original' | 'retro' | 'replica';
export type Rarity = 'Comum' | 'Rara' | 'Muito rara' | 'Lendária';
export type MatchRelation = 'worn' | 'prepared' | 'attended' | 'related';
export type Relationship = 'self' | 'none' | 'friends' | 'outgoing' | 'incoming';

export interface Person {
  id: string;
  name: string;
  avatar: string | null;
}

/** Jogo de verdade, compartilhado por todos. */
export interface Match {
  id: string;
  home: string;
  away: string;
  homeScore: number | null;
  awayScore: number | null;
  /** AAAA, AAAA-MM ou AAAA-MM-DD, como toda data da ficha. */
  date: string;
  competition: string;
  stadium: string;
  canEdit: boolean;
  hasSheet: boolean;
}
export type MatchInput = Omit<Match, 'id' | 'canEdit' | 'hasSheet'>;
export type Side = 'home' | 'away';
export type Period = 'first' | 'second' | 'extra1' | 'extra2';
/** Com `period`, o minuto conta desde o começo dele; sem, desde o começo do jogo. */
export interface MatchMoment {
  side: Side;
  minute: number | null;
  added: number | null;
  period: Period | null;
}
export type GoalKind = 'goal' | 'penalty' | 'own';
/** Gol contra fica do lado de quem ganhou o gol. */
export type Goal = MatchMoment & { name: string; kind: GoalKind };
export type Card = MatchMoment & { name: string; color: 'yellow' | 'red' };
export type Sub = MatchMoment & { out: string; in: string };
export interface LineupPlayer {
  number: string;
  name: string;
  bench: boolean;
  captain: boolean;
}
export interface Lineup {
  coach: string;
  players: LineupPlayer[];
}
export interface SheetInput {
  phase: string;
  time: string;
  crowd: number | null;
  paid: number | null;
  gate: string;
  referee: string;
  assistants: string[];
  /** Só os gols da prorrogação, que já estão no placar. */
  extraHome: number | null;
  extraAway: number | null;
  penHome: number | null;
  penAway: number | null;
  home: Lineup;
  away: Lineup;
  goals: Goal[];
  cards: Card[];
  subs: Sub[];
  text: string;
  source: string;
  photo: string | null;
}
export type Sheet = SheetInput & { thumb: string | null };
export interface MatchSide {
  slug: string;
  crest: string | null;
  hasPage: boolean;
  /** Quem da escalação tem página de jogador. */
  players: string[];
}
export interface MatchDetail {
  match: Match;
  sheet: Sheet | null;
  author: Person | null;
  home: MatchSide;
  away: MatchSide;
  shirts: ShirtSummary[];
}
export interface MatchLink {
  match: Match;
  relation: MatchRelation;
  notes: string;
}
/** Lugar na camisa, nas medidas do molde 3D (o mesmo sistema de `ShirtShape`). */
export interface Spot {
  side: 'front' | 'back';
  x: number;
  y: number;
}
/** Traço da assinatura, feito por cima da tinta: [x, y, milissegundos]. */
export interface Ink {
  strokes: [number, number, number][][];
  width: number;
}
export type PointKind = 'detail' | 'patch' | 'repair' | 'label' | 'match';
export interface ShirtPoint {
  kind: PointKind;
  title: string;
  text: string;
  photo: string | null;
  spot: Spot;
}
export interface Autograph {
  signer: string;
  date: string;
  place: string;
  notes: string;
  photo: string | null;
  certificate: string | null;
  spot: Spot | null;
  ink: Ink | null;
}
export interface Provenance {
  from: string;
  how: string;
  date: string;
  notes: string;
}
export type Privacy = Record<'provenance' | 'value' | 'certificates', Visibility>;

/** Camisa como vem nas listas: só a miniatura da frente. */
export interface ShirtSummary {
  id: string;
  name: string;
  year: number | null;
  team: string;
  size: string;
  type: string;
  model: string;
  condition: string;
  tags: string;
  details: string;
  status: ShirtStatus;
  visibility: Visibility;
  price: number | null;
  thumb: string | null;
  color: string | null;
  edition: Edition;
  /** Vazia: calculada pelo ano e pela edição. */
  rarity: Rarity | '';
  /** Conservação, de 1 a 10. */
  grade: number | null;
  maker: string;
  player: string;
  number: string;
  signers: string[];
  matchCount: number;
  /** Valor estimado; nas listas só vem nas camisas do próprio dono. */
  worth: number | null;
  /** Já tem modelo 3D feito a partir das fotos. */
  model3d: boolean;
  isMine: boolean;
  favorite: boolean;
  likeCount: number;
  likedByMe: boolean;
  commentCount: number;
  createdAt: number;
}

export interface Shirt extends ShirtSummary {
  front: string | null;
  back: string | null;
  gallery: string[];
  sponsors: string;
  autographs: Autograph[];
  points: ShirtPoint[];
  matches: MatchLink[];
  provenance: Provenance;
  paid: number | null;
  receipts: string[];
  /** Só o dono recebe. */
  privacy: Privacy | null;
  /** Visitantes também podem fazer a imagem para stories. */
  shareable: boolean;
  model3dStatus: 'none' | 'queued' | 'working' | 'ready' | 'failed';
  /** Muda quando o modelo é refeito. */
  model3dVersion: number;
  canAdjustNeck: boolean;
}

export type Wall = 'white' | 'blue' | 'green' | 'burgundy' | 'graphite';
/** Foto enviada pelo dono ou link de fora (vídeo, matéria). */
export interface RoomMedia {
  kind: 'photo' | 'link';
  url: string;
  thumb: string | null;
  caption: string;
}
export interface RoomItem {
  shirt: ShirtSummary;
  /** Texto da plaquinha. */
  text: string;
  /** O que se abre ao chegar perto. */
  story: string;
  media: RoomMedia[];
  /** Mostra a taça ao lado. */
  cup: boolean;
  /** O que o time ganhou no ano da camisa, da mais importante pra menos. */
  cups: { name: string; level: TrophyLevel }[];
}
export type StoryInput = Pick<RoomItem, 'text' | 'story' | 'media'>;
/** Camisa que a pessoa procura. */
export interface Wish {
  id: string;
  team: string;
  year: number | null;
  type: string;
  size: string;
  note: string;
  /** 1 seria legal, 2 quero, 3 procuro muito. */
  priority: 1 | 2 | 3;
  /** Só vem para o dono. */
  maxPrice: number | null;
  photo: string | null;
  thumb: string | null;
}
export type WishInput = Omit<Wish, 'id' | 'thumb'>;
/** Quem tem uma camisa que a pessoa procura. */
export interface WishMatch {
  total: number;
  shirts: { id: string; name: string; thumb: string | null; status: ShirtSummary['status']; owner: Person }[];
}
export interface Notice {
  id: string;
  kind: 'found' | 'wanted' | 'like' | 'comment' | 'reply' | 'friend';
  from: Person;
  shirt: { id: string; name: string; year: number | null; team: string; thumb: string | null; status: ShirtSummary['status']; price: number | null } | null;
  /** O comentário. */
  text: string;
  read: boolean;
  createdAt: number;
}

export type HistoryKind = 'trophy' | 'idol' | 'crest' | 'moment' | 'stadium' | 'coach' | 'fact' | 'match';
export type FactTopic = 'fullname' | 'founded' | 'city' | 'colors' | 'nickname' | 'mascot' | 'anthem' | 'rival';
export type TrophyLevel = 'national' | 'regional' | 'state' | 'city' | 'friendly';
/** Um pedaço da história de um time: taça, ídolo, escudo, momento, estádio, técnico ou dado da ficha. */
export interface History {
  id: string;
  kind: HistoryKind;
  team: string;
  slug: string;
  /** Qual dado da ficha; o valor vai no nome. */
  topic: FactTopic | null;
  /** Competição, ídolo, estádio, técnico, o que aconteceu; vazio no escudo. */
  name: string;
  year: number | null;
  until: number | null;
  /** Só se sabe a década. */
  decade: boolean;
  level: TrophyLevel | null;
  number: string;
  text: string;
  source: string;
  photo: string | null;
  thumb: string | null;
  match: string | null;
  status: 'pending' | 'approved' | 'refused';
  replaces: string | null;
  reason: string;
  author: Person | null;
}
/** `match`: o jogo que decidiu a taça, ou o do momento. */
export type HistoryInput = Omit<History, 'id' | 'slug' | 'thumb' | 'status' | 'reason' | 'author'>;
/** `before` é o que está na página, quando a proposta é uma correção. */
export type Proposal = MyProposal & { before: History | null };
/** Na súmula vêm o jogo, o que foi proposto e o que está publicado. */
export type MyProposal = History & { played: Match | null; sheet: Sheet | null; sheetBefore: Sheet | null };
export interface TeamCard {
  slug: string;
  name: string;
  shirts: number;
  collectors: number;
  trophies: number;
  crest: string | null;
}
export interface TeamMark {
  slug: string;
  name: string;
  years: number[];
}
export interface Team {
  slug: string;
  name: string;
  trophies: History[];
  idols: History[];
  crests: History[];
  moments: History[];
  stadiums: History[];
  coaches: History[];
  facts: History[];
  /** Só os que têm súmula. */
  matches: (Match & { phase: string; text: string })[];
  makers: TeamMark[];
  sponsors: TeamMark[];
  collectors: number;
  shirtCount: number;
  shirts: ShirtSummary[];
}

/** Um patrocinador no museu de alguém; `years` e `shirts` vêm das camisas que quem olha pode ver. */
export interface SponsorCard {
  slug: string;
  name: string;
  text: string;
  told: boolean;
  years: number[];
  shirts: string[];
}
export interface Sponsor extends StoryInput {
  slug: string;
  name: string;
  saved: boolean;
  isMine: boolean;
}
export type NextRoom = Pick<Room, 'id' | 'name' | 'wall'>;
/** Sala do museu: camisas na parede, na ordem da visita. */
export interface Room {
  id: string;
  name: string;
  text: string;
  wall: Wall;
  visibility: Visibility;
  isMine: boolean;
  items: RoomItem[];
}
/** A sala vista de fora, na lista. */
export interface RoomCard extends Pick<Room, 'id' | 'name' | 'wall' | 'visibility'> {
  count: number;
  covers: Pick<ShirtSummary, 'thumb' | 'color'>[];
}
export type RoomInput = Pick<Room, 'name' | 'text' | 'wall' | 'visibility'> & { items: { shirt: string; text: string; cup?: boolean }[] };

export type NeckPoint = [number, number];
/** Foto recortada e os pontos da borda da gola, em pixels dessa foto. */
export interface NeckSide {
  image: string;
  width: number;
  height: number;
  neck: NeckPoint[];
}
export type NeckSides = Partial<Record<'f' | 'b', NeckSide>>;

export type ShirtInput = Pick<
  Shirt,
  | 'name' | 'year' | 'team' | 'size' | 'type' | 'model' | 'condition' | 'tags' | 'details'
  | 'status' | 'visibility' | 'price' | 'front' | 'back' | 'gallery' | 'color'
  | 'edition' | 'rarity' | 'grade' | 'maker' | 'sponsors' | 'player' | 'number'
  | 'autographs' | 'matches' | 'provenance' | 'paid' | 'worth' | 'receipts'
> & { privacy: Privacy };

export interface FeedPost extends ShirtSummary {
  image: string | null;
  owner: Person;
}

export interface PublicUser extends Person {
  age: string;
  location: string;
  bio: string;
  teams: string;
  createdAt: string;
}
export interface User extends PublicUser {
  email: string;
  /** Aprova a história dos times. */
  admin: boolean;
}

export interface Comment {
  id: string;
  text: string;
  author: Person;
  canDelete: boolean;
  createdAt: number;
}

export interface Conversation {
  user: Person;
  lastMessageText: string;
  lastMessageAt: number;
  lastMessageFromMe: boolean;
  unreadCount: number;
}

export interface ChatMessage {
  id: string;
  text: string;
  fromMe: boolean;
  createdAt: number;
}

export interface UploadedImage {
  url: string;
  thumb: string;
  color: string;
}

export type FeedFilter = 'all' | 'friends' | 'venda' | 'troca';
