import mongoose from 'mongoose';

const inningsSummarySchema = new mongoose.Schema(
  {
    innings: { type: Number, required: true },
    battingTeam: { type: String, required: true },
    runs: { type: Number, required: true },
    wickets: { type: Number, required: true },
    overs: { type: String, required: true },
    summary: { type: String, required: true },
    highlights: [{ type: String }],
    generatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const teamSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    shortName: { type: String, required: true },
    color: { type: String, default: '#10b981' },
    players: [{ type: String }],
  },
  { _id: false }
);

const matchSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    title: { type: String, required: true },
    subtitle: { type: String, default: '' },
    venue: { type: String, default: '' },
    format: { type: String, enum: ['T20', 'ODI', 'TEST', 'DEMO'], default: 'T20' },
    totalOvers: { type: Number, default: 20 },
    status: {
      type: String,
      enum: ['scheduled', 'live', 'innings_break', 'completed'],
      default: 'live',
    },
    teams: {
      type: [teamSchema],
      required: true,
      validate: (arr) => arr.length === 2,
    },
    toss: { type: String, default: '' },
    currentInnings: { type: Number, default: 1 },
    lastSeq: { type: Number, default: 0 },
    target: { type: Number, default: null },
    result: { type: String, default: '' },
    cycleNumber: { type: Number, default: 1 },
    inningsSummaries: { type: [inningsSummarySchema], default: [] },
  },
  { timestamps: true }
);

export const Match = mongoose.model('Match', matchSchema);
