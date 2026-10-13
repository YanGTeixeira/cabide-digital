import { Schema, model, Document, Types } from 'mongoose';

export interface UserDoc extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  age: string;
  location: string;
  bio: string;
  teams: string;
  avatar: string | null;
  createdAt: Date;
}

const UserSchema = new Schema<UserDoc>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    age: { type: String, default: '' },
    location: { type: String, default: '' },
    bio: { type: String, default: '' },
    teams: { type: String, default: '' },
    avatar: { type: String, default: null },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

export const User = model<UserDoc>('User', UserSchema);

/** Formato seguro do usuário pra devolver nas respostas da API (sem o hash da senha). */
export function toPublicUser(u: UserDoc) {
  return {
    id: u._id.toString(),
    name: u.name,
    email: u.email,
    age: u.age,
    location: u.location,
    bio: u.bio,
    teams: u.teams,
    avatar: u.avatar,
    createdAt: u.createdAt,
  };
}
