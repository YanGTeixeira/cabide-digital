import { Schema, model, Types } from 'mongoose';
import { thumbUrl } from '../lib/storage.js';

export interface UserDoc {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  recoveryHash: string | null; // do código que troca a senha esquecida
  session: number; // sobe quando a senha muda, e os logins antigos param de valer
  age: string;
  location: string;
  bio: string;
  teams: string;
  avatar: string | null;
  wishVisibility: 'public' | 'friends' | 'private'; // quem vê a lista de camisas procuradas
  admin: boolean; // aprova a história dos times; só se liga pelo script
  createdAt: Date;
}

const UserSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    recoveryHash: { type: String, default: null },
    session: { type: Number, default: 0 },
    age: { type: String, default: '' },
    location: { type: String, default: '' },
    bio: { type: String, default: '' },
    teams: { type: String, default: '' },
    avatar: { type: String, default: null },
    wishVisibility: { type: String, enum: ['public', 'friends', 'private'], default: 'public' },
    admin: { type: Boolean, default: false },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const User = model<UserDoc>('User', UserSchema);

/** Perfil visível pra qualquer pessoa logada. */
export function toPublicUser(u: UserDoc) {
  return {
    id: u._id.toString(),
    name: u.name,
    age: u.age,
    location: u.location,
    bio: u.bio,
    teams: u.teams,
    avatar: thumbUrl(u.avatar),
    createdAt: u.createdAt,
  };
}

/** Perfil da própria conta: inclui o e-mail. */
export const toOwnUser = (u: UserDoc) => ({ ...toPublicUser(u), email: u.email, admin: !!u.admin, hasRecovery: !!u.recoveryHash });

/** Cartão mínimo de pessoa, usado em feed, comentários, amigos e conversas. */
export function toPerson(u: any) {
  return u?._id
    ? { id: u._id.toString() as string, name: u.name as string, avatar: thumbUrl(u.avatar) }
    : { id: '', name: 'Conta removida', avatar: null };
}
