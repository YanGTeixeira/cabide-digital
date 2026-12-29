import { Schema, model, Types } from 'mongoose';

export const REPORT_KIND = ['person', 'shirt', 'room', 'post', 'comment', 'message'] as const;
export const REPORT_REASON = ['scam', 'offensive', 'spam', 'photo', 'other'] as const;

export interface ReportDoc {
  _id: Types.ObjectId;
  key: string; // a mesma pessoa não denuncia duas vezes a mesma coisa
  by: Types.ObjectId;
  about: Types.ObjectId; // de quem é o que foi denunciado
  kind: (typeof REPORT_KIND)[number];
  target: Types.ObjectId;
  reason: (typeof REPORT_REASON)[number];
  text: string;
  excerpt: string; // como estava na hora: quem escreveu pode apagar depois
  photo: string | null;
  open: boolean;
  createdAt: Date;
}

const ReportSchema = new Schema<ReportDoc>(
  {
    key: { type: String, required: true, unique: true },
    by: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    about: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: REPORT_KIND, required: true },
    target: { type: Schema.Types.ObjectId, required: true },
    reason: { type: String, enum: REPORT_REASON, required: true },
    text: { type: String, default: '' },
    excerpt: { type: String, default: '' },
    photo: { type: String, default: null },
    open: { type: Boolean, default: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
ReportSchema.index({ open: 1, _id: 1 });

export const Report = model<ReportDoc>('Report', ReportSchema);
