import mongoose from 'mongoose';

const predictionSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userName: { type: String, required: true },
    innings: { type: Number, required: true, min: 1, max: 2 },
    over: { type: Number, required: true, min: 0 }, // 0-indexed over number matching Ball.over
    bucket: {
      type: String,
      required: true,
      enum: ['0-5', '6-10', '11+'],
    },
    status: {
      type: String,
      enum: ['pending', 'scored'],
      default: 'pending',
    },
    actualRuns: { type: Number, default: null },
    actualBucket: { type: String, enum: [null, '0-5', '6-10', '11+'], default: null },
    points: { type: Number, default: 0 },
  },
  { timestamps: true }
);

// Enforce strictly one prediction per fan per over per innings per match
predictionSchema.index({ matchId: 1, userId: 1, innings: 1, over: 1 }, { unique: true });
predictionSchema.index({ matchId: 1, innings: 1, over: 1, status: 1 });

export const Prediction = mongoose.model('Prediction', predictionSchema);
