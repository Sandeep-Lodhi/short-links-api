import mongoose from 'mongoose';

const linkSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    code: { type: String, required: true, unique: true },
    url: { type: String, required: true, maxlength: 2048 },
    clicks: { type: Number, default: 0 },
    lastClickedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// The list endpoint filters by owner and sorts by creation time or clicks.
linkSchema.index({ owner: 1, createdAt: -1 });
linkSchema.index({ owner: 1, clicks: -1 });

linkSchema.set('toJSON', {
  transform: (_doc, ret) => {
    ret.id = ret._id.toString();
    delete ret._id;
    delete ret.__v;
    return ret;
  },
});

export default mongoose.model('Link', linkSchema);
