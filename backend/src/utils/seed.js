import bcrypt from 'bcryptjs';
import { config } from '../config.js';
import { User } from '../models/User.js';
import { Match } from '../models/Match.js';

export const DEMO_MATCH_ID = 'demo';

export const DEFAULT_TEAMS = [
  {
    name: 'India',
    shortName: 'IND',
    color: '#0ea5e9',
    players: [
      'Rohit Sharma',
      'Yashasvi Jaiswal',
      'Virat Kohli',
      'Suryakumar Yadav',
      'Hardik Pandya',
      'Rishabh Pant',
      'Ravindra Jadeja',
      'Axar Patel',
      'Jasprit Bumrah',
      'Arshdeep Singh',
      'Kuldeep Yadav',
    ],
  },
  {
    name: 'Australia',
    shortName: 'AUS',
    color: '#f59e0b',
    players: [
      'Travis Head',
      'David Warner',
      'Mitchell Marsh',
      'Glenn Maxwell',
      'Marcus Stoinis',
      'Tim David',
      'Matthew Wade',
      'Pat Cummins',
      'Mitchell Starc',
      'Adam Zampa',
      'Josh Hazlewood',
    ],
  },
];

export async function seedInitialData() {
  // 1. Seed default admin user
  let admin = await User.findOne({ email: config.adminEmail });
  if (!admin) {
    const passwordHash = await bcrypt.hash(config.adminPassword, 10);
    admin = await User.create({
      name: config.adminName,
      email: config.adminEmail,
      passwordHash,
      role: 'admin',
    });
  }

  // 2. Seed always-live `demo` match
  let demo = await Match.findOne({ matchId: DEMO_MATCH_ID });
  if (!demo) {
    demo = await Match.create({
      matchId: DEMO_MATCH_ID,
      title: 'India vs Australia',
      subtitle: 'Krikbuzz Live Demo T20 · Always-On',
      venue: 'Wankhede Stadium, Mumbai',
      format: 'T20',
      totalOvers: 6, // Crisp 6-over live thriller so innings end & loop cleanly
      status: 'live',
      teams: DEFAULT_TEAMS,
      toss: 'India won the toss and elected to bat first',
      currentInnings: 1,
      lastSeq: 0,
      cycleNumber: 1,
    });
  }

  return { admin, demo };
}
