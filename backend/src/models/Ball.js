import mongoose from 'mongoose';

const ballSchema = new mongoose.Schema(
  {
    matchId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    innings: { type: Number, required: true, min: 1, max: 2 },
    over: { type: Number, required: true, min: 0 }, // 0-indexed over number (over 0 is "1st over")
    ballInOver: { type: Number, required: true, min: 0 }, // legal balls completed in this over BEFORE/AT this ball (1-6 for legal)
    overLabel: { type: String, required: true }, // e.g. "0.1", "3.4", "4.0"
    battingTeam: { type: String, required: true },
    bowlingTeam: { type: String, required: true },
    batter: { type: String, required: true },
    nonStriker: { type: String, required: true },
    bowler: { type: String, required: true },
    runsBat: { type: Number, required: true, default: 0 },
    runsExtra: { type: Number, required: true, default: 0 },
    totalRuns: { type: Number, required: true, default: 0 },
    extraType: {
      type: String,
      enum: [null, 'wide', 'noball', 'bye', 'legbye'],
      default: null,
    },
    isLegal: { type: Boolean, required: true, default: true },
    isBoundary: { type: Boolean, default: false },
    isSix: { type: Boolean, default: false },
    isWicket: { type: Boolean, default: false },
    wicketType: {
      type: String,
      enum: [null, 'bowled', 'caught', 'lbw', 'run out', 'stumped'],
      default: null,
    },
    dismissedPlayer: { type: String, default: null },
    commentary: { type: String, default: '' },
    commentarySource: { type: String, enum: ['pending', 'llm', 'template'], default: 'pending' },
    ts: { type: Date, default: Date.now },
  },
  { timestamps: false }
);

ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });
ballSchema.index({ matchId: 1, innings: 1, over: 1 });

export const Ball = mongoose.model('Ball', ballSchema);
