import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  BlockDelta,
  ChatMessage,
  EconomyTransaction,
  Faction,
  FriendStatus,
  GameMode,
  InfinityStoneId,
  PlayerProfile,
  PowerId,
  RemotePlayerState,
  RoomInvite,
  SuitId,
  SuitTier,
  TeamScoreState,
  VillainMasteryState,
  WorldMeta,
  WorldSaveData,
  WorldTheme,
} from './src/shared/types.ts';
import {
  applyXpGainToProfile,
  CHALLENGE_MAP,
  clampSuitTier,
  getChallengeProgress,
  getSuitUpgradeCost,
  MAX_ACTIVE_COMPANIONS,
  normalizeResources,
  SUIT_TIERS,
  VILLAIN_COMPANION_MAP,
} from './src/shared/progression.ts';
import {
  applyVillainMasteryXp,
  EVIL_RANKS,
  getEvilRank,
  getVillainMastery,
  getVillainMissionProgress,
  getVillainPowerRankSpecs,
  VILLAIN_ACHIEVEMENT_MAP,
  VILLAIN_MISSION_MAP,
} from './src/shared/evilSystem.ts';
import { CHARACTER_MAP } from './src/game/characters.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16
    ? process.env.SESSION_SECRET
    : crypto.randomBytes(32).toString('hex');

const SESSION_COOKIE_NAME = 'blockverse_sid';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 7;

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(process.cwd(), '.data'));
const DB_FILE = path.resolve(DATA_DIR, 'db.json');

if (!DB_FILE.startsWith(DATA_DIR + path.sep)) {
  throw new Error('Invalid database path');
}

interface SessionEntry {
  userId: string;
  username: string;
  isGuest: boolean;
  expiresAt: number;
}

interface StoredUser {
  profile: PlayerProfile;
  passwordHash: string;
  salt: string;
  recoveryCodeHash?: string;
  recoverySalt?: string;
  saves: Record<string, WorldSaveData>;
}

interface StoredWorld {
  meta: Omit<WorldMeta, 'activePlayers' | 'blockEditCount'>;
  deltas: Record<string, number>;
  chat: ChatMessage[];
}

interface DatabaseSchema {
  users: Record<string, StoredUser>;
  worlds: Record<string, StoredWorld>;
  sessions?: Record<string, SessionEntry>;
  invites?: RoomInvite[];
}

// New players start as normal blocky Steve-style human avatars with 0 unlocked superheroes/villains
const STARTER_CHARACTERS: string[] = [];

const STARTER_POWERS: PowerId[] = ['flight', 'repulsor', 'shield', 'fire'];

function createStarterWorlds(now: number): Record<string, StoredWorld> {
  return {
    'world-neometro': {
      meta: {
        id: 'world-neometro',
        name: 'Neo-Metro Prime',
        roomCode: 'METR01',
        seed: 42081,
        mode: 'superhero',
        theme: 'futuristic_city',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Futuristic Superhero City',
        updatedAt: now,
      },
      deltas: {},
      chat: [
        {
          id: 'sys-1',
          username: 'System',
          text: 'Welcome to Neo-Metro Prime! Swing between skyscrapers or hunt the 6 Infinity Stone shrines.',
          timestamp: now,
          system: true,
        },
      ],
    },
    'world-xandar': {
      meta: {
        id: 'world-xandar',
        name: 'Xandar-9 Exoplanet',
        roomCode: 'XAND02',
        seed: 64120,
        mode: 'free_roam',
        theme: 'alien_planet',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Alien Exoplanet & Crystal Canyons',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-aegislab': {
      meta: {
        id: 'world-aegislab',
        name: 'Aegis Secret Labs',
        roomCode: 'LABS03',
        seed: 51904,
        mode: 'team_missions',
        theme: 'secret_lab',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Secret Superhero Laboratories',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-avalon': {
      meta: {
        id: 'world-avalon',
        name: 'Avalon Eldritch Realm',
        roomCode: 'AVAL04',
        seed: 15823,
        mode: 'creative',
        theme: 'magical_kingdom',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Ancient Magical Kingdoms',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-frostpeak': {
      meta: {
        id: 'world-frostpeak',
        name: 'Jotun Frostpeak',
        roomCode: 'FRST05',
        seed: 91734,
        mode: 'survival',
        theme: 'frozen_world',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Frozen Cryo World',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-orbital': {
      meta: {
        id: 'world-orbital',
        name: 'Orbital Nexus Station',
        roomCode: 'ORBT06',
        seed: 33891,
        mode: 'multiplayer',
        theme: 'space_station',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Deep Space Station',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-doomspire': {
      meta: {
        id: 'world-doomspire',
        name: 'Doomspire Vault',
        roomCode: 'DOOM07',
        seed: 77319,
        mode: 'villain',
        theme: 'villain_base',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Underground Villain Bases',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-astral': {
      meta: {
        id: 'world-astral',
        name: 'Astral Mirror Dimension',
        roomCode: 'ASTR08',
        seed: 88217,
        mode: 'boss_battle',
        theme: 'cosmic_dimension',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Cosmic Dimension Arena',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
    'world-arena': {
      meta: {
        id: 'world-arena',
        name: 'Multiverse Clash Arena',
        roomCode: 'CLSH09',
        seed: 99105,
        mode: 'heroes_vs_villains',
        theme: 'futuristic_city',
        isPublic: true,
        ownerUsername: 'MultiverseCore',
        biomeTheme: 'Heroes vs Villains Skyline',
        updatedAt: now,
      },
      deltas: {},
      chat: [],
    },
  };
}

function createInitialDb(): DatabaseSchema {
  return {
    users: {},
    worlds: createStarterWorlds(Date.now()),
    sessions: {},
    invites: [],
  };
}

const VALID_POWERS = new Set<PowerId>([
  'speed',
  'thunder',
  'ice',
  'fire',
  'flight',
  'teleport',
  'strength',
  'shield',
  'web',
  'cosmic',
  'repulsor',
  'magnetism',
  'illusion',
  'size_shift',
  'chaos_magic',
  'regeneration',
  'gauntlet_snap',
  'void_rift',
  'shadow_cloak',
  'doom_beam',
  'plague_nova',
  'meteor_slam',
  'dread_shield',
]);

const VALID_SUITS = new Set<SuitId>([
  'rookie',
  'volt',
  'cryo',
  'solar',
  'shadow',
  'aegis',
  'astral',
]);

const VALID_MODES = new Set<GameMode>([
  'creative',
  'survival',
  'superhero',
  'villain',
  'heroes_vs_villains',
  'multiplayer',
  'boss_battle',
  'free_roam',
  'team_missions',
]);

const VALID_THEMES = new Set<WorldTheme>([
  'futuristic_city',
  'alien_planet',
  'secret_lab',
  'magical_kingdom',
  'frozen_world',
  'space_station',
  'villain_base',
  'cosmic_dimension',
]);

const VALID_STONES = new Set<InfinityStoneId>([
  'space',
  'mind',
  'reality',
  'power',
  'time',
  'soul',
]);

const VALID_AVATAR_IDS = new Set([
  'portal',
  'iron',
  'spider',
  'shield',
  'bolt',
  'flame',
  'frost',
  'cosmic',
  'crown',
  'skull',
  'star',
  'gem',
]);

function padEquippedPowers(raw: unknown): (PowerId | null)[] {
  const base: (PowerId | null)[] = Array.isArray(raw)
    ? raw.slice(0, 8).map((pw) => (typeof pw === 'string' && VALID_POWERS.has(pw as PowerId) ? (pw as PowerId) : null))
    : [...STARTER_POWERS];
  while (base.length < 8) base.push(null);
  return base;
}

function sanitizeSafeAvatarUrl(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 320) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

function sanitizeEmail(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed || trimmed.length > 120) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(trimmed)) return undefined;
  return trimmed;
}

function sanitizeSuitStones(
  raw: unknown,
  activeSuit: SuitId,
  fallbackCollected: InfinityStoneId[]
): Partial<Record<SuitId, InfinityStoneId[]>> {
  const result: Partial<Record<SuitId, InfinityStoneId[]>> = {};
  if (raw && typeof raw === 'object') {
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
      if (VALID_SUITS.has(k as SuitId) && Array.isArray(v)) {
        result[k as SuitId] = Array.from(
          new Set(
            v.filter(
              (s): s is InfinityStoneId =>
                typeof s === 'string' && VALID_STONES.has(s as InfinityStoneId)
            )
          )
        );
      }
    }
  }
  if (!result[activeSuit]) {
    result[activeSuit] = [...fallbackCollected];
  }
  return result;
}

function backfillProfile(
  p: Partial<PlayerProfile>,
  id: string,
  username: string,
  isGuest: boolean,
  hasRecoveryCode = false
): PlayerProfile {
  const activeSuit: SuitId =
    typeof p.activeSuit === 'string' && VALID_SUITS.has(p.activeSuit as SuitId)
      ? (p.activeSuit as SuitId)
      : 'rookie';
  const collectedStones = Array.isArray(p.collectedStones)
    ? p.collectedStones.filter(
        (s): s is InfinityStoneId => typeof s === 'string' && VALID_STONES.has(s as InfinityStoneId)
      )
    : [];
  const suitStones = sanitizeSuitStones(p.suitStones, activeSuit, collectedStones);
  return {
    id: p.id || id,
    username: p.username || username,
    isGuest: typeof p.isGuest === 'boolean' ? p.isGuest : isGuest,
    email: sanitizeEmail(p.email),
    avatarId:
      typeof p.avatarId === 'string' && VALID_AVATAR_IDS.has(p.avatarId) ? p.avatarId : 'portal',
    avatarColor:
      typeof p.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(p.avatarColor)
        ? p.avatarColor
        : '#38bdf8',
    avatarUrl: sanitizeSafeAvatarUrl(p.avatarUrl),
    hasRecoveryCode: Boolean(p.hasRecoveryCode || hasRecoveryCode),
    createdAt: typeof p.createdAt === 'number' ? p.createdAt : Date.now(),
    xp: typeof p.xp === 'number' ? p.xp : 0,
    level: typeof p.level === 'number' ? p.level : 1,
    coins: typeof p.coins === 'number' ? p.coins : 120,
    faction: p.faction === 'villain' ? 'villain' : 'hero',
    activeCharacterId:
      typeof p.activeCharacterId === 'string' &&
      Array.isArray(p.unlockedCharacters) &&
      p.unlockedCharacters.includes(p.activeCharacterId)
        ? p.activeCharacterId
        : '',
    unlockedCharacters: Array.isArray(p.unlockedCharacters)
      ? p.unlockedCharacters.filter(
          (c: unknown): c is string => typeof c === 'string' && /^[a-z0-9_]{2,40}$/.test(c)
        )
      : [...STARTER_CHARACTERS],
    activeSuit,
    unlockedSuits:
      Array.isArray(p.unlockedSuits) && p.unlockedSuits.length > 0 ? p.unlockedSuits : ['rookie'],
    unlockedPowers:
      Array.isArray(p.unlockedPowers) && p.unlockedPowers.length > 0
        ? p.unlockedPowers
        : [...STARTER_POWERS],
    powerLevels:
      p.powerLevels && typeof p.powerLevels === 'object'
        ? p.powerLevels
        : { flight: 1, repulsor: 1, shield: 1, fire: 1 },
    equippedPowers:
      Array.isArray(p.equippedPowers) && p.equippedPowers.length >= 4
        ? padEquippedPowers(p.equippedPowers)
        : padEquippedPowers(STARTER_POWERS),
    collectedStones: [...(suitStones[activeSuit] ?? collectedStones)],
    suitStones,
    suitTiers: (() => {
      const out: Record<string, SuitTier> = {};
      if (p.suitTiers && typeof p.suitTiers === 'object') {
        for (const [cid, tier] of Object.entries(p.suitTiers)) {
          if (/^[a-z0-9_]{2,40}$/.test(cid)) {
            out[cid] = clampSuitTier(tier);
          }
        }
      }
      return out;
    })(),
    resources: normalizeResources(p.resources),
    recruitedVillains: Array.isArray(p.recruitedVillains)
      ? Array.from(
          new Set(
            p.recruitedVillains.filter(
              (v): v is string => typeof v === 'string' && Boolean(VILLAIN_COMPANION_MAP[v])
            )
          )
        )
      : [],
    activeCompanions: (() => {
      const rec = new Set(
        Array.isArray(p.recruitedVillains)
          ? p.recruitedVillains.filter(
              (v): v is string => typeof v === 'string' && Boolean(VILLAIN_COMPANION_MAP[v])
            )
          : []
      );
      if (!Array.isArray(p.activeCompanions)) return [];
      return Array.from(
        new Set(p.activeCompanions.filter((v): v is string => typeof v === 'string' && rec.has(v)))
      ).slice(0, MAX_ACTIVE_COMPANIONS);
    })(),
    claimedLevelRewards: Array.isArray(p.claimedLevelRewards)
      ? Array.from(
          new Set(
            p.claimedLevelRewards
              .map((n) => Math.floor(Number(n)))
              .filter((n) => Number.isFinite(n) && n >= 2 && n <= 999)
          )
        )
      : [],
    claimedChallenges: Array.isArray(p.claimedChallenges)
      ? Array.from(
          new Set(
            p.claimedChallenges.filter(
              (c): c is string => typeof c === 'string' && Boolean(CHALLENGE_MAP[c])
            )
          )
        )
      : [],
    transactions: Array.isArray(p.transactions)
      ? p.transactions
          .filter(
            (t): t is EconomyTransaction =>
              Boolean(t) &&
              typeof t === 'object' &&
              typeof t.id === 'string' &&
              typeof t.label === 'string' &&
              typeof t.coinsDelta === 'number' &&
              typeof t.timestamp === 'number'
          )
          .slice(0, 60)
      : [],
    evilReputation: Math.max(0, Math.floor(Number(p.evilReputation) || 0)),
    villainLevels: (() => {
      const out: Record<string, VillainMasteryState> = {};
      if (p.villainLevels && typeof p.villainLevels === 'object') {
        for (const [vid, raw] of Object.entries(p.villainLevels)) {
          if (CHARACTER_MAP[vid]?.faction === 'villain' && raw && typeof raw === 'object') {
            out[vid] = {
              level: Math.max(1, Math.min(50, Math.floor(Number(raw.level) || 1))),
              xp: Math.max(0, Math.floor(Number(raw.xp) || 0)),
              powerRank: clampSuitTier(raw.powerRank),
            };
          }
        }
      }
      return out;
    })(),
    completedVillainMissions: Array.isArray(p.completedVillainMissions)
      ? Array.from(
          new Set(
            p.completedVillainMissions.filter(
              (id): id is string => typeof id === 'string' && Boolean(VILLAIN_MISSION_MAP[id])
            )
          )
        )
      : [],
    unlockedVillainAchievements: Array.isArray(p.unlockedVillainAchievements)
      ? Array.from(
          new Set(
            p.unlockedVillainAchievements.filter(
              (id): id is string => typeof id === 'string' && Boolean(VILLAIN_ACHIEVEMENT_MAP[id])
            )
          )
        )
      : [],
    completedMissions: Array.isArray(p.completedMissions) ? p.completedMissions : [],
    achievements: Array.isArray(p.achievements) ? p.achievements : [],
    friends: Array.isArray(p.friends) ? p.friends : [],
    stats: {
      blocksBroken: Number(p.stats?.blocksBroken) || 0,
      blocksPlaced: Number(p.stats?.blocksPlaced) || 0,
      powersUsed: Number(p.stats?.powersUsed) || 0,
      basesDiscovered: Number(p.stats?.basesDiscovered) || 0,
      bossesDefeated: Number(p.stats?.bossesDefeated) || 0,
      stonesCollected: Number(p.stats?.stonesCollected) || 0,
      distanceTraveled: Number(p.stats?.distanceTraveled) || 0,
      enemiesDefeated: Number(p.stats?.enemiesDefeated) || 0,
      challengesWon: Number(p.stats?.challengesWon) || 0,
      totalXpEarned: Number(p.stats?.totalXpEarned) || 0,
      suitsUpgraded: Number(p.stats?.suitsUpgraded) || 0,
      evilActions: Number(p.stats?.evilActions) || 0,
      villainMissionsCompleted: Number(p.stats?.villainMissionsCompleted) || 0,
      npcReactionsTriggered: Number(p.stats?.npcReactionsTriggered) || 0,
    },
  };
}

function grantEvilReputationAndMilestones(p: PlayerProfile, addRep: number): { rankedUpTo: number | null } {
  const prevRep = Math.max(0, p.evilReputation || 0);
  const prevRank = getEvilRank(prevRep).rank;
  const nextRep = Math.min(1_000_000, prevRep + Math.max(0, Math.floor(addRep)));
  p.evilReputation = nextRep;
  const nextRank = getEvilRank(nextRep).rank;
  let rankedUpTo: number | null = null;
  if (nextRank > prevRank) {
    rankedUpTo = nextRank;
    for (const rankDef of EVIL_RANKS) {
      if (rankDef.rank > prevRank && rankDef.rank <= nextRank && rankDef.rewardCoins > 0) {
        p.coins += rankDef.rewardCoins;
        p.transactions = [
          {
            id: `tx-evrank-${rankDef.rank}-${Date.now()}`,
            type: 'villain_mission' as const,
            label: `Evil Rank ${rankDef.rank}: ${rankDef.title}`,
            coinsDelta: rankDef.rewardCoins,
            timestamp: Date.now(),
          },
          ...(p.transactions || []),
        ].slice(0, 60);
      }
    }
    if (nextRank >= 3) {
      grantVillainAchievement(p, 'vach-evil-rank-3');
    }
  }
  return { rankedUpTo };
}

function grantVillainAchievement(p: PlayerProfile, achievementId: string): boolean {
  const def = VILLAIN_ACHIEVEMENT_MAP[achievementId];
  if (!def) return false;
  if (!Array.isArray(p.unlockedVillainAchievements)) p.unlockedVillainAchievements = [];
  if (p.unlockedVillainAchievements.includes(achievementId)) return false;
  p.unlockedVillainAchievements.push(achievementId);
  if (def.rewardCoins > 0) {
    p.coins += def.rewardCoins;
    p.transactions = [
      {
        id: `tx-vach-${achievementId}-${Date.now()}`,
        type: 'challenge_reward' as const,
        label: `Villain Achievement: ${def.title}`,
        coinsDelta: def.rewardCoins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);
  }
  if (def.rewardReputation > 0) {
    grantEvilReputationAndMilestones(p, def.rewardReputation);
  }
  return true;
}

function loadDb(): DatabaseSchema {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && typeof parsed === 'object' && parsed.worlds && parsed.users) {
        const starterWorlds = createStarterWorlds(Date.now());
        for (const [wid, sw] of Object.entries(starterWorlds)) {
          if (!parsed.worlds[wid]) {
            parsed.worlds[wid] = sw;
          }
        }
        for (const [wid, w] of Object.entries(parsed.worlds)) {
          if (!w.meta.theme) {
            w.meta.theme = starterWorlds[wid]?.meta.theme || 'futuristic_city';
          }
          if (wid === 'world-frostpeak') {
            w.meta.theme = 'frozen_world';
            w.meta.biomeTheme = 'Frozen Cryo World';
          }
        }
        for (const u of Object.values(parsed.users)) {
          u.profile = backfillProfile(
            u.profile,
            u.profile.id,
            u.profile.username,
            u.profile.isGuest,
            Boolean(u.recoveryCodeHash)
          );
        }
        if (!parsed.sessions || typeof parsed.sessions !== 'object') {
          parsed.sessions = {};
        } else {
          const now = Date.now();
          for (const [tok, entry] of Object.entries(parsed.sessions)) {
            if (!entry || entry.expiresAt <= now) {
              delete parsed.sessions[tok];
            }
          }
        }
        if (!Array.isArray(parsed.invites)) {
          parsed.invites = [];
        } else {
          const cutoff = Date.now() - 1000 * 60 * 60 * 24;
          parsed.invites = parsed.invites.filter((inv) => inv && inv.createdAt >= cutoff);
        }
        return parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load DB, initializing fresh state:', err);
  }
  const fresh = createInitialDb();
  saveDbSync(fresh);
  return fresh;
}

let saveTimer: NodeJS.Timeout | null = null;
function saveDbSync(database: DatabaseSchema) {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = path.resolve(DATA_DIR, 'db.tmp.json');
    if (!tmpFile.startsWith(DATA_DIR + path.sep)) return;
    fs.writeFileSync(tmpFile, JSON.stringify(database), 'utf-8');
    fs.renameSync(tmpFile, DB_FILE);
  } catch (err) {
    console.error('Failed to persist DB:', err);
  }
}

function scheduleDbSave() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveDbSync(db);
  }, 1200);
}

const db = loadDb();

const sessions = new Map<string, SessionEntry>();
if (db.sessions) {
  const now = Date.now();
  for (const [tok, entry] of Object.entries(db.sessions)) {
    if (entry && entry.expiresAt > now) {
      sessions.set(tok, entry);
    }
  }
}
const guestProfiles = new Map<string, { profile: PlayerProfile; saves: Record<string, WorldSaveData> }>();

function signToken(payload: string): string {
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('hex');
  return `${payload}.${sig}`;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const pair of cookieHeader.split(';')) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        out[key] = decodeURIComponent(val);
      } catch {
        out[key] = val;
      }
    }
  }
  return out;
}

function isSecureRequest(req: express.Request): boolean {
  const proto = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim();
  return req.secure || proto === 'https';
}

function setSessionCookie(req: express.Request, res: express.Response, token: string) {
  const maxAgeSec = Math.floor(SESSION_TTL_MS / 1000);
  const encoded = encodeURIComponent(token);
  if (isSecureRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=${encoded}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; SameSite=Lax`
    );
  }
}

function clearSessionCookie(req: express.Request, res: express.Response) {
  if (isSecureRequest(req)) {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
    );
  } else {
    res.setHeader(
      'Set-Cookie',
      `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`
    );
  }
}

function extractRequestToken(req: express.Request): { token: string; viaCookie: boolean } | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) return { token: cookieToken, viaCookie: true };
  return null;
}

function verifyTokenDirect(token?: string): SessionEntry | null {
  if (!token) return null;
  const entry = sessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(token);
    if (db.sessions && db.sessions[token]) {
      delete db.sessions[token];
      scheduleDbSave();
    }
    return null;
  }
  return entry;
}

function verifyRequestSession(req: express.Request): (SessionEntry & { token: string }) | null {
  const extracted = extractRequestToken(req);
  if (!extracted) return null;
  // Require custom header or matching/allowed Origin on cookie-authenticated mutations
  if (extracted.viaCookie && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const hasCustomHeader = Boolean(req.headers['x-requested-with']);
    const origin = req.headers.origin;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    const sameHostOrigin =
      typeof origin === 'string' &&
      (origin === `https://${host}` || origin === `http://${host}` || isAllowedOrigin(origin));
    if (!hasCustomHeader && !sameHostOrigin) {
      return null;
    }
  }
  const entry = verifyTokenDirect(extracted.token);
  if (!entry) return null;
  return { ...entry, token: extracted.token };
}

function createSession(userId: string, username: string, isGuest: boolean): string {
  const raw = crypto.randomBytes(24).toString('hex');
  const token = signToken(raw);
  const entry: SessionEntry = {
    userId,
    username,
    isGuest,
    expiresAt: Date.now() + SESSION_TTL_MS,
  };
  sessions.set(token, entry);
  if (!isGuest) {
    if (!db.sessions) db.sessions = {};
    db.sessions[token] = entry;
    scheduleDbSave();
  }
  return token;
}

function revokeSession(token: string) {
  sessions.delete(token);
  if (db.sessions && db.sessions[token]) {
    delete db.sessions[token];
    scheduleDbSave();
  }
}

function revokeAllUserSessions(userId: string) {
  let changed = false;
  for (const [tok, entry] of sessions.entries()) {
    if (entry.userId === userId) {
      sessions.delete(tok);
      if (db.sessions && db.sessions[tok]) {
        delete db.sessions[tok];
      }
      changed = true;
    }
  }
  if (changed) scheduleDbSave();
}

function generateRecoveryCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len: number) => {
    let s = '';
    for (let i = 0; i < len; i++) s += alphabet[crypto.randomInt(0, alphabet.length)];
    return s;
  };
  return `BV-${part(4)}-${part(4)}-${part(4)}`;
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(storedHash, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function createDefaultProfile(
  id: string,
  username: string,
  isGuest: boolean,
  opts?: { email?: string; hasRecoveryCode?: boolean }
): PlayerProfile {
  return backfillProfile(
    { email: opts?.email, hasRecoveryCode: opts?.hasRecoveryCode },
    id,
    username,
    isGuest,
    Boolean(opts?.hasRecoveryCode)
  );
}

const DEFAULT_ALLOWED_ORIGINS = [
  'https://brilliant-sawine-1f474c.netlify.app',
  'http://localhost:3000',
  'http://127.0.0.1:3000',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
];

function getAllowedOrigins(): Set<string> {
  const set = new Set<string>(DEFAULT_ALLOWED_ORIGINS);
  const envSources = [
    process.env.APP_URL,
    process.env.ALLOWED_ORIGINS,
    process.env.CORS_ORIGIN && process.env.CORS_ORIGIN !== '*' ? process.env.CORS_ORIGIN : '',
  ];
  for (const src of envSources) {
    if (!src) continue;
    for (const part of src.split(',')) {
      const cleaned = part.trim().replace(/\/+$/, '');
      if (cleaned && /^https?:\/\//i.test(cleaned)) {
        set.add(cleaned);
      }
    }
  }
  return set;
}

function isAllowedOrigin(origin: string): boolean {
  const cleaned = origin.trim().replace(/\/+$/, '');
  if (getAllowedOrigins().has(cleaned)) return true;
  // Allow AI Studio preview origins and Netlify deploy previews for this site
  if (/^https:\/\/[a-z0-9-]+--brilliant-sawine-1f474c\.netlify\.app$/i.test(cleaned)) return true;
  if (/^https:\/\/ais-(dev|pre)-[a-z0-9-]+\.[a-z0-9-]+\.run\.app$/i.test(cleaned)) return true;
  return false;
}

const authRateBuckets = new Map<string, { count: number; resetAt: number }>();
function checkAuthRateLimit(ip: string, limit = 25, windowMs = 60_000): boolean {
  const now = Date.now();
  const bucket = authRateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    authRateBuckets.set(ip, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (bucket.count >= limit) return false;
  bucket.count += 1;
  return true;
}

function sanitizeUsername(name: unknown): string | null {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim().replace(/[^a-zA-Z0-9_\- ]/g, '');
  if (trimmed.length < 2 || trimmed.length > 20) return null;
  return trimmed;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[crypto.randomInt(0, chars.length)];
  }
  return code;
}

interface RoomClient {
  ws: WebSocket;
  userId: string;
  username: string;
  worldId: string;
  state: RemotePlayerState;
}

const rooms = new Map<string, Map<string, RoomClient>>();
const roomScores = new Map<string, TeamScoreState>();
const onlineUsers = new Map<string, { worldId: string; worldName: string; roomCode: string }>();
const userSockets = new Map<string, Set<WebSocket>>();

function pushToUserSockets(username: string, payload: unknown) {
  const set = userSockets.get(username.toLowerCase());
  if (!set) return;
  const encoded = JSON.stringify(payload);
  for (const sock of set) {
    if (sock.readyState === WebSocket.OPEN) {
      sock.send(encoded);
    }
  }
}

function getOrInitRoomScore(worldId: string): TeamScoreState {
  let s = roomScores.get(worldId);
  if (!s) {
    s = {
      heroScore: 0,
      villainScore: 0,
      teamMissionProgress: 0,
      teamMissionTarget: 40,
      teamMissionTitle: 'Multiverse Co-Op: Build & Defend Together (40 Actions)',
    };
    roomScores.set(worldId, s);
  }
  return s;
}

function getWorldMetaWithCounts(world: StoredWorld): WorldMeta {
  const room = rooms.get(world.meta.id);
  return {
    ...world.meta,
    activePlayers: room ? room.size : 0,
    blockEditCount: Object.keys(world.deltas).length,
  };
}


const THEME_LABELS: Record<WorldTheme, string> = {
  futuristic_city: 'Futuristic Superhero City',
  alien_planet: 'Alien Planet',
  secret_lab: 'Secret Laboratory',
  magical_kingdom: 'Ancient Magical Kingdom',
  frozen_world: 'Frozen World',
  space_station: 'Space Station',
  villain_base: 'Underground Villain Base',
  cosmic_dimension: 'Cosmic Dimension',
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);

  app.use((req, res, next) => {
    const origin = req.headers.origin;
    const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
    if (typeof origin === 'string') {
      const sameOrigin = origin === `https://${host}` || origin === `http://${host}`;
      if (sameOrigin || isAllowedOrigin(origin)) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
      }
    }
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Requested-With');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (req, res) => {
    let activePlayers = 0;
    for (const r of rooms.values()) activePlayers += r.size;
    const origin = typeof req.headers.origin === 'string' ? req.headers.origin : null;
    res.json({
      ok: true,
      service: 'THE ULTIMATE BLOCKVERSE .io',
      version: '1.0',
      websocket: '/ws',
      activePlayers,
      activeRooms: rooms.size,
      registeredUsers: Object.keys(db.users).length,
      corsAllowed: origin ? isAllowedOrigin(origin) : true,
      timestamp: Date.now(),
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
      return;
    }
    const username = sanitizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const rawEmail = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const email = rawEmail ? sanitizeEmail(rawEmail) : undefined;

    if (!username) {
      res.status(400).json({ error: 'Username must be 2–20 letters, numbers, spaces, _ or -.' });
      return;
    }
    if (password.length < 6 || password.length > 100) {
      res.status(400).json({ error: 'Password must be between 6 and 100 characters.' });
      return;
    }
    if (rawEmail && !email) {
      res.status(400).json({ error: 'Please enter a valid email address or leave it blank.' });
      return;
    }
    const key = username.toLowerCase();
    if (db.users[key]) {
      res.status(409).json({ error: 'Username is already taken. Try another name.' });
      return;
    }
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const recoveryCode = generateRecoveryCode();
    const recoverySalt = crypto.randomBytes(16).toString('hex');
    const recoveryCodeHash = hashPassword(recoveryCode, recoverySalt);
    const id = `usr-${crypto.randomUUID()}`;
    const profile = createDefaultProfile(id, username, false, { email, hasRecoveryCode: true });
    db.users[key] = {
      profile,
      passwordHash,
      salt,
      recoveryCodeHash,
      recoverySalt,
      saves: {},
    };
    const token = createSession(id, username, false);
    scheduleDbSave();
    setSessionCookie(req, res, token);
    res.status(201).json({ token, profile, recoveryCode });
  });

  app.post('/api/auth/login', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip)) {
      res.status(429).json({ error: 'Too many login attempts. Please wait a minute.' });
      return;
    }
    const username = sanitizeUsername(req.body?.username);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required.' });
      return;
    }
    const key = username.toLowerCase();
    const user = db.users[key];
    if (!user || !verifyPassword(password, user.salt, user.passwordHash)) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    const token = createSession(user.profile.id, user.profile.username, false);
    setSessionCookie(req, res, token);
    res.json({ token, profile: user.profile });
  });

  app.post('/api/auth/logout', (req, res) => {
    const extracted = extractRequestToken(req);
    if (extracted?.token) {
      revokeSession(extracted.token);
    }
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  app.get('/api/auth/session', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Not signed in' });
      return;
    }
    const record = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!record) {
      revokeSession(session.token);
      clearSessionCookie(req, res);
      res.status(401).json({ error: 'Session expired' });
      return;
    }
    res.json({ token: session.token, profile: record.profile });
  });

  app.post('/api/auth/recover', (req, res) => {
    const ip = req.ip || 'unknown';
    if (!checkAuthRateLimit(ip, 10, 60_000)) {
      res.status(429).json({ error: 'Too many recovery attempts. Please wait a minute.' });
      return;
    }
    const username = sanitizeUsername(req.body?.username);
    const recoveryCode =
      typeof req.body?.recoveryCode === 'string' ? req.body.recoveryCode.trim().toUpperCase() : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    if (!username || !recoveryCode) {
      res.status(400).json({ error: 'Username and recovery key are required.' });
      return;
    }
    if (newPassword.length < 6 || newPassword.length > 100) {
      res.status(400).json({ error: 'New password must be between 6 and 100 characters.' });
      return;
    }
    const user = db.users[username.toLowerCase()];
    if (
      !user ||
      !user.recoveryCodeHash ||
      !user.recoverySalt ||
      !verifyPassword(recoveryCode, user.recoverySalt, user.recoveryCodeHash)
    ) {
      res.status(401).json({ error: 'Invalid username or recovery key.' });
      return;
    }
    const nextSalt = crypto.randomBytes(16).toString('hex');
    user.salt = nextSalt;
    user.passwordHash = hashPassword(newPassword, nextSalt);

    const nextRecoveryCode = generateRecoveryCode();
    const nextRecoverySalt = crypto.randomBytes(16).toString('hex');
    user.recoverySalt = nextRecoverySalt;
    user.recoveryCodeHash = hashPassword(nextRecoveryCode, nextRecoverySalt);
    user.profile.hasRecoveryCode = true;

    revokeAllUserSessions(user.profile.id);
    const token = createSession(user.profile.id, user.profile.username, false);
    scheduleDbSave();
    setSessionCookie(req, res, token);
    res.json({ token, profile: user.profile, recoveryCode: nextRecoveryCode });
  });

  app.post('/api/auth/recovery-code/regenerate', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session || session.isGuest) {
      res.status(401).json({ error: 'Sign in with a registered account to generate a recovery key.' });
      return;
    }
    const user = db.users[session.username.toLowerCase()];
    if (!user) {
      res.status(404).json({ error: 'Account not found.' });
      return;
    }
    const recoveryCode = generateRecoveryCode();
    const recoverySalt = crypto.randomBytes(16).toString('hex');
    user.recoverySalt = recoverySalt;
    user.recoveryCodeHash = hashPassword(recoveryCode, recoverySalt);
    user.profile.hasRecoveryCode = true;
    scheduleDbSave();
    res.json({ recoveryCode });
  });

  app.post('/api/auth/guest', (req, res) => {
    const requested = sanitizeUsername(req.body?.username);
    const suffix = crypto.randomInt(100, 999);
    const username = requested || `Hero_${suffix}`;
    const id = `gst-${crypto.randomUUID()}`;
    const profile = createDefaultProfile(id, username, true);
    guestProfiles.set(id, { profile, saves: {} });
    const token = createSession(id, username, true);
    setSessionCookie(req, res, token);
    res.json({ token, profile });
  });

  app.get('/api/profile', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    if (session.isGuest) {
      const guest = guestProfiles.get(session.userId);
      if (!guest) {
        res.status(404).json({ error: 'Profile not found' });
        return;
      }
      res.json({ profile: guest.profile });
      return;
    }
    const user = db.users[session.username.toLowerCase()];
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    res.json({ profile: user.profile });
  });

  app.patch('/api/profile', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    const p = targetRecord.profile;
    const body = req.body || {};

    if (typeof body.email === 'string') {
      const trimmed = body.email.trim();
      if (!trimmed) {
        p.email = undefined;
      } else {
        const validEmail = sanitizeEmail(trimmed);
        if (!validEmail) {
          res.status(400).json({ error: 'Invalid email address.' });
          return;
        }
        p.email = validEmail;
      }
    }
    if (typeof body.avatarId === 'string' && VALID_AVATAR_IDS.has(body.avatarId)) {
      p.avatarId = body.avatarId;
    }
    if (typeof body.avatarColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(body.avatarColor)) {
      p.avatarColor = body.avatarColor;
    }
    if (typeof body.avatarUrl === 'string') {
      const trimmed = body.avatarUrl.trim();
      if (!trimmed) {
        p.avatarUrl = undefined;
      } else {
        const safe = sanitizeSafeAvatarUrl(trimmed);
        if (!safe) {
          res.status(400).json({ error: 'Profile image URL must start with https://' });
          return;
        }
        p.avatarUrl = safe;
      }
    }
    if (typeof body.xp === 'number' && Number.isFinite(body.xp) && body.xp >= 0) {
      p.xp = Math.min(10_000_000, Math.floor(body.xp));
    }
    if (typeof body.level === 'number' && Number.isFinite(body.level) && body.level >= 1) {
      p.level = Math.min(999, Math.floor(body.level));
    }
    if (typeof body.coins === 'number' && Number.isFinite(body.coins) && body.coins >= 0) {
      p.coins = Math.min(10_000_000, Math.floor(body.coins));
    }
    if (body.faction === 'hero' || body.faction === 'villain') {
      p.faction = body.faction;
    }
    if (Array.isArray(body.unlockedCharacters)) {
      p.unlockedCharacters = Array.from(
        new Set(
          body.unlockedCharacters
            .filter((c: unknown): c is string => typeof c === 'string' && /^[a-z0-9_]{2,40}$/.test(c))
            .slice(0, 80)
        )
      );
    }
    if (body.activeCharacterId === '') {
      p.activeCharacterId = '';
    } else if (
      typeof body.activeCharacterId === 'string' &&
      /^[a-z0-9_]{2,40}$/.test(body.activeCharacterId) &&
      p.unlockedCharacters.includes(body.activeCharacterId)
    ) {
      p.activeCharacterId = body.activeCharacterId;
    } else if (p.activeCharacterId && !p.unlockedCharacters.includes(p.activeCharacterId)) {
      p.activeCharacterId = '';
    }
    if (typeof body.activeSuit === 'string' && VALID_SUITS.has(body.activeSuit as SuitId)) {
      p.activeSuit = body.activeSuit as SuitId;
    }
    if (Array.isArray(body.unlockedSuits)) {
      p.unlockedSuits = body.unlockedSuits.filter(
        (s: unknown): s is SuitId => typeof s === 'string' && VALID_SUITS.has(s as SuitId)
      );
    }
    if (Array.isArray(body.unlockedPowers)) {
      p.unlockedPowers = body.unlockedPowers.filter(
        (pw: unknown): pw is PowerId => typeof pw === 'string' && VALID_POWERS.has(pw as PowerId)
      );
    }
    if (body.powerLevels && typeof body.powerLevels === 'object') {
      const nextLevels: Partial<Record<PowerId, number>> = {};
      for (const [k, v] of Object.entries(body.powerLevels)) {
        if (VALID_POWERS.has(k as PowerId) && typeof v === 'number' && v >= 1 && v <= 5) {
          nextLevels[k as PowerId] = Math.floor(v);
        }
      }
      p.powerLevels = nextLevels;
    }
    if (Array.isArray(body.equippedPowers) && body.equippedPowers.length >= 4 && body.equippedPowers.length <= 8) {
      p.equippedPowers = padEquippedPowers(body.equippedPowers);
    }
    if (Array.isArray(body.collectedStones)) {
      p.collectedStones = Array.from(
        new Set(
          body.collectedStones.filter(
            (s: unknown): s is InfinityStoneId =>
              typeof s === 'string' && VALID_STONES.has(s as InfinityStoneId)
          )
        )
      );
    }
    if (body.suitStones && typeof body.suitStones === 'object') {
      p.suitStones = sanitizeSuitStones(body.suitStones, p.activeSuit, p.collectedStones);
      p.collectedStones = [...(p.suitStones[p.activeSuit] ?? p.collectedStones)];
    }
    if (Array.isArray(body.completedMissions)) {
      p.completedMissions = body.completedMissions
        .filter((m: unknown): m is string => typeof m === 'string' && m.length <= 64)
        .slice(0, 100);
    }
    if (Array.isArray(body.achievements)) {
      p.achievements = body.achievements
        .filter((a: unknown): a is string => typeof a === 'string' && a.length <= 64)
        .slice(0, 100);
    }
    // suitTiers, recruitedVillains, and claimedChallenges are mutated exclusively by /api/economy/* routes
    if (body.resources && typeof body.resources === 'object') {
      p.resources = normalizeResources(body.resources);
    }
    if (Array.isArray(body.activeCompanions)) {
      const owned = new Set(p.recruitedVillains || []);
      p.activeCompanions = Array.from(
        new Set<string>(
          body.activeCompanions.filter(
            (v: unknown): v is string => typeof v === 'string' && owned.has(v)
          )
        )
      ).slice(0, MAX_ACTIVE_COMPANIONS);
    }
    if (Array.isArray(body.claimedLevelRewards)) {
      const merged = new Set(p.claimedLevelRewards || []);
      for (const lv of body.claimedLevelRewards) {
        const n = Math.floor(Number(lv));
        if (Number.isFinite(n) && n >= 2 && n <= p.level) merged.add(n);
      }
      p.claimedLevelRewards = Array.from(merged);
    }
    if (typeof body.evilReputation === 'number' && Number.isFinite(body.evilReputation)) {
      const targetRep = Math.min(1_000_000, Math.floor(body.evilReputation));
      const deltaRep = Math.max(0, targetRep - (p.evilReputation || 0));
      if (deltaRep > 0) {
        grantEvilReputationAndMilestones(p, Math.min(200, deltaRep));
      }
    }
    if (body.villainLevels && typeof body.villainLevels === 'object') {
      if (!p.villainLevels) p.villainLevels = {};
      for (const [vid, raw] of Object.entries(body.villainLevels as Record<string, unknown>)) {
        if (
          p.unlockedCharacters.includes(vid) &&
          CHARACTER_MAP[vid]?.faction === 'villain' &&
          raw &&
          typeof raw === 'object'
        ) {
          const r = raw as Record<string, unknown>;
          const cur = getVillainMastery(p, vid);
          const nextLevel = Math.max(cur.level, Math.min(50, Math.floor(Number(r.level) || cur.level)));
          const nextXp =
            nextLevel > cur.level
              ? Math.max(0, Math.floor(Number(r.xp) || 0))
              : Math.max(cur.xp, Math.floor(Number(r.xp) || cur.xp));
          // Keep powerRank strictly governed by /api/economy/upgrade-villain
          p.villainLevels[vid] = { level: nextLevel, xp: nextXp, powerRank: cur.powerRank };
        }
      }
    }
    if (body.stats && typeof body.stats === 'object') {
      p.stats = {
        blocksBroken: Math.max(p.stats.blocksBroken || 0, Number(body.stats.blocksBroken) || 0),
        blocksPlaced: Math.max(p.stats.blocksPlaced || 0, Number(body.stats.blocksPlaced) || 0),
        powersUsed: Math.max(p.stats.powersUsed || 0, Number(body.stats.powersUsed) || 0),
        basesDiscovered: Math.max(p.stats.basesDiscovered || 0, Number(body.stats.basesDiscovered) || 0),
        bossesDefeated: Math.max(p.stats.bossesDefeated || 0, Number(body.stats.bossesDefeated) || 0),
        stonesCollected: Math.max(p.stats.stonesCollected || 0, Number(body.stats.stonesCollected) || 0),
        distanceTraveled: Math.max(p.stats.distanceTraveled || 0, Number(body.stats.distanceTraveled) || 0),
        enemiesDefeated: Math.max(p.stats.enemiesDefeated || 0, Number(body.stats.enemiesDefeated) || 0),
        challengesWon: Math.max(p.stats.challengesWon || 0, Number(body.stats.challengesWon) || 0),
        totalXpEarned: Math.max(p.stats.totalXpEarned || 0, Number(body.stats.totalXpEarned) || 0),
        suitsUpgraded: Math.max(p.stats.suitsUpgraded || 0, Number(body.stats.suitsUpgraded) || 0),
        evilActions: Math.max(p.stats.evilActions || 0, Number(body.stats.evilActions) || 0),
        villainMissionsCompleted: Math.max(
          p.stats.villainMissionsCompleted || 0,
          Number(body.stats.villainMissionsCompleted) || 0
        ),
        npcReactionsTriggered: Math.max(
          p.stats.npcReactionsTriggered || 0,
          Number(body.stats.npcReactionsTriggered) || 0
        ),
      };
    }

    if (!session.isGuest) {
      scheduleDbSave();
    }
    res.json({ profile: p });
  });

  // ── AUTHORITATIVE ECONOMY & PROGRESSION ROUTES ──

  app.post('/api/economy/upgrade-suit', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const characterId = typeof req.body?.characterId === 'string' ? req.body.characterId.trim() : '';
    const charDef = CHARACTER_MAP[characterId];
    if (!charDef) {
      res.status(400).json({ error: 'Unknown character.' });
      return;
    }
    const p = targetRecord.profile;
    if (!p.unlockedCharacters.includes(characterId)) {
      res.status(403).json({ error: `Unlock ${charDef.name} before upgrading their suit.` });
      return;
    }
    if (!p.suitTiers) p.suitTiers = {};
    const currentTier: SuitTier = clampSuitTier(p.suitTiers[characterId] || 1);
    if (currentTier >= 5) {
      res.status(409).json({ error: `${charDef.name}'s suit is already at Ultimate Tier (5/5).` });
      return;
    }
    const nextTier = (currentTier + 1) as SuitTier;
    const cost = getSuitUpgradeCost(nextTier, charDef.rarity);
    const resources = normalizeResources(p.resources);

    if (p.coins < cost.coins) {
      res.status(400).json({ error: `Need ${cost.coins} coins (you have ${p.coins}).` });
      return;
    }
    if (
      resources.alloy < cost.resources.alloy ||
      resources.energyCore < cost.resources.energyCore ||
      resources.cosmicShard < cost.resources.cosmicShard
    ) {
      res.status(400).json({ error: 'Not enough suit upgrade resources.' });
      return;
    }

    p.coins -= cost.coins;
    p.resources = {
      alloy: resources.alloy - cost.resources.alloy,
      energyCore: resources.energyCore - cost.resources.energyCore,
      cosmicShard: resources.cosmicShard - cost.resources.cosmicShard,
    };
    p.suitTiers[characterId] = nextTier;
    p.stats.suitsUpgraded = (p.stats.suitsUpgraded || 0) + 1;
    p.transactions = [
      {
        id: `tx-upg-${characterId}-t${nextTier}-${Date.now()}`,
        type: 'suit_upgrade' as const,
        label: `Upgraded ${charDef.name} to ${SUIT_TIERS[nextTier].name} (Tier ${nextTier})`,
        coinsDelta: -cost.coins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    if (!session.isGuest) scheduleDbSave();
    res.json({ profile: p, characterId, newTier: nextTier, cost });
  });

  app.post('/api/economy/recruit-villain', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const villainId = typeof req.body?.villainId === 'string' ? req.body.villainId.trim() : '';
    const vDef = VILLAIN_COMPANION_MAP[villainId];
    if (!vDef) {
      res.status(400).json({ error: 'Unknown villain NPC.' });
      return;
    }
    const p = targetRecord.profile;
    if (!Array.isArray(p.recruitedVillains)) p.recruitedVillains = [];
    if (!Array.isArray(p.activeCompanions)) p.activeCompanions = [];

    if (p.recruitedVillains.includes(villainId)) {
      res.status(409).json({ error: `${vDef.name} is already recruited!` });
      return;
    }
    if (p.level < vDef.requiredLevel) {
      res.status(400).json({ error: `Requires Player Level ${vDef.requiredLevel}.` });
      return;
    }
    if (p.coins < vDef.priceCoins) {
      res.status(400).json({ error: `Need ${vDef.priceCoins} coins (you have ${p.coins}).` });
      return;
    }

    p.coins -= vDef.priceCoins;
    p.recruitedVillains.push(villainId);
    let autoSummoned = false;
    if (p.activeCompanions.length < MAX_ACTIVE_COMPANIONS) {
      p.activeCompanions.push(villainId);
      autoSummoned = true;
    }
    p.transactions = [
      {
        id: `tx-vil-${villainId}-${Date.now()}`,
        type: 'villain_recruit' as const,
        label: `Recruited Villain NPC: ${vDef.name}`,
        coinsDelta: -vDef.priceCoins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    if (!session.isGuest) scheduleDbSave();
    res.json({ profile: p, villainId, autoSummoned });
  });

  app.post('/api/economy/toggle-companion', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const villainId = typeof req.body?.villainId === 'string' ? req.body.villainId.trim() : '';
    const action = req.body?.action === 'dismiss' ? 'dismiss' : 'summon';
    const vDef = VILLAIN_COMPANION_MAP[villainId];
    if (!vDef) {
      res.status(400).json({ error: 'Unknown villain NPC.' });
      return;
    }
    const p = targetRecord.profile;
    if (!Array.isArray(p.recruitedVillains) || !p.recruitedVillains.includes(villainId)) {
      res.status(403).json({ error: `Recruit ${vDef.name} first.` });
      return;
    }
    if (!Array.isArray(p.activeCompanions)) p.activeCompanions = [];

    if (action === 'dismiss') {
      p.activeCompanions = p.activeCompanions.filter((id) => id !== villainId);
    } else {
      if (!p.activeCompanions.includes(villainId)) {
        if (p.activeCompanions.length >= MAX_ACTIVE_COMPANIONS) {
          res.status(400).json({
            error: `Maximum ${MAX_ACTIVE_COMPANIONS} active companions allowed. Dismiss one first.`,
          });
          return;
        }
        p.activeCompanions.push(villainId);
      }
    }
    if (!session.isGuest) scheduleDbSave();
    res.json({ profile: p });
  });

  app.post('/api/economy/claim-challenge', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const challengeId = typeof req.body?.challengeId === 'string' ? req.body.challengeId.trim() : '';
    const ch = CHALLENGE_MAP[challengeId];
    if (!ch) {
      res.status(400).json({ error: 'Unknown challenge.' });
      return;
    }
    const p = targetRecord.profile;
    if (!Array.isArray(p.claimedChallenges)) p.claimedChallenges = [];
    if (p.claimedChallenges.includes(challengeId)) {
      res.status(409).json({ error: 'Challenge reward already claimed.' });
      return;
    }
    const progress = getChallengeProgress(p, ch);
    if (progress < ch.target) {
      res.status(400).json({ error: `Challenge incomplete (${progress}/${ch.target}).` });
      return;
    }

    p.claimedChallenges.push(challengeId);
    p.coins += ch.rewardCoins;
    const resPool = normalizeResources(p.resources);
    p.resources = {
      alloy: resPool.alloy + ch.rewardResources.alloy,
      energyCore: resPool.energyCore + ch.rewardResources.energyCore,
      cosmicShard: resPool.cosmicShard + ch.rewardResources.cosmicShard,
    };
    p.stats.challengesWon = (p.stats.challengesWon || 0) + 1;
    p.transactions = [
      {
        id: `tx-chal-${challengeId}-${Date.now()}`,
        type: 'challenge_reward' as const,
        label: `Challenge: ${ch.title}`,
        coinsDelta: ch.rewardCoins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    const xpResult = applyXpGainToProfile(p, ch.rewardXp);
    targetRecord.profile = xpResult.profile;
    if (!session.isGuest) scheduleDbSave();
    res.json({
      profile: targetRecord.profile,
      challengeId,
      leveledUpTo: xpResult.leveledUpTo,
      coinsGranted: ch.rewardCoins + xpResult.coinsGranted,
      resourcesGranted: {
        alloy: ch.rewardResources.alloy + xpResult.resourcesGranted.alloy,
        energyCore: ch.rewardResources.energyCore + xpResult.resourcesGranted.energyCore,
        cosmicShard: ch.rewardResources.cosmicShard + xpResult.resourcesGranted.cosmicShard,
      },
    });
  });

  app.post('/api/economy/buy-character', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const characterId = typeof req.body?.characterId === 'string' ? req.body.characterId.trim() : '';
    const charDef = CHARACTER_MAP[characterId];
    if (!charDef) {
      res.status(400).json({ error: 'Unknown character.' });
      return;
    }
    if (charDef.isSecret) {
      res.status(403).json({ error: `${charDef.name} is unlocked through Infinity Stone shrines.` });
      return;
    }
    const p = targetRecord.profile;
    if (!Array.isArray(p.unlockedCharacters)) p.unlockedCharacters = [];
    if (p.unlockedCharacters.includes(characterId)) {
      res.status(409).json({ error: `${charDef.name} is already unlocked!` });
      return;
    }
    if (p.level < charDef.requiredLevel) {
      res.status(400).json({ error: `Requires Player Level ${charDef.requiredLevel}.` });
      return;
    }
    if (p.coins < charDef.costCoins) {
      res.status(400).json({ error: `Need ${charDef.costCoins} coins (you have ${p.coins}).` });
      return;
    }

    p.coins -= charDef.costCoins;
    p.unlockedCharacters.push(characterId);
    const autoEquip = req.body?.autoEquip !== false;
    if (autoEquip) {
      p.activeCharacterId = characterId;
      p.faction = charDef.faction;
    }
    const unlockedSet = new Set(p.unlockedPowers || []);
    const powerLevels = { ...(p.powerLevels || {}) };
    for (const pw of charDef.abilities) {
      unlockedSet.add(pw);
      if (!powerLevels[pw]) powerLevels[pw] = 1;
    }
    p.unlockedPowers = Array.from(unlockedSet);
    p.powerLevels = powerLevels;
    if (autoEquip) {
      p.equippedPowers = padEquippedPowers(charDef.abilities);
    }

    const newlyUnlockedAchievements: string[] = [];
    if (charDef.faction === 'villain') {
      if (!p.villainLevels) p.villainLevels = {};
      if (!p.villainLevels[characterId]) {
        p.villainLevels[characterId] = { level: 1, xp: 0, powerRank: 1 };
      }
      if (grantVillainAchievement(p, 'vach-first-purchase')) {
        newlyUnlockedAchievements.push('vach-first-purchase');
      }
      if (charDef.isPowerfulVillain && grantVillainAchievement(p, 'vach-apex-owner')) {
        newlyUnlockedAchievements.push('vach-apex-owner');
      }
      const ownedVillainCount = p.unlockedCharacters.filter(
        (id) => CHARACTER_MAP[id]?.faction === 'villain'
      ).length;
      if (ownedVillainCount >= 3 && grantVillainAchievement(p, 'vach-legion-three')) {
        newlyUnlockedAchievements.push('vach-legion-three');
      }
    }

    p.transactions = [
      {
        id: `tx-buy-${characterId}-${Date.now()}`,
        type: 'character_buy' as const,
        label: `Unlocked ${charDef.faction === 'villain' ? 'Villain' : 'Hero'}: ${charDef.name}`,
        coinsDelta: -charDef.costCoins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    if (!session.isGuest) scheduleDbSave();
    res.json({
      profile: p,
      characterId,
      unlockedAchievements: newlyUnlockedAchievements,
    });
  });

  app.post('/api/economy/upgrade-villain', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const villainId = typeof req.body?.villainId === 'string' ? req.body.villainId.trim() : '';
    const charDef = CHARACTER_MAP[villainId];
    if (!charDef || charDef.faction !== 'villain') {
      res.status(400).json({ error: 'Unknown villain character.' });
      return;
    }
    const p = targetRecord.profile;
    if (!p.unlockedCharacters.includes(villainId)) {
      res.status(403).json({ error: `Purchase ${charDef.name} before upgrading their powers.` });
      return;
    }
    const cur = getVillainMastery(p, villainId);
    if (cur.powerRank >= 5) {
      res.status(409).json({ error: `${charDef.name} is already at Omega Power Rank 5.` });
      return;
    }
    const nextRank = (cur.powerRank + 1) as SuitTier;
    const spec = getVillainPowerRankSpecs(nextRank, charDef.rarity);
    if ((p.evilReputation || 0) < spec.requiredReputation) {
      res.status(400).json({
        error: `Requires ${spec.requiredReputation} Evil Reputation (you have ${p.evilReputation || 0}).`,
      });
      return;
    }
    if (p.coins < spec.coins) {
      res.status(400).json({ error: `Need ${spec.coins} coins (you have ${p.coins}).` });
      return;
    }

    p.coins -= spec.coins;
    if (!p.villainLevels) p.villainLevels = {};
    p.villainLevels[villainId] = { ...cur, powerRank: nextRank };
    p.stats.suitsUpgraded = (p.stats.suitsUpgraded || 0) + 1;

    const unlockedAchievements: string[] = [];
    if (grantVillainAchievement(p, 'vach-upgrade-villain')) {
      unlockedAchievements.push('vach-upgrade-villain');
    }
    p.transactions = [
      {
        id: `tx-vupg-${villainId}-r${nextRank}-${Date.now()}`,
        type: 'villain_upgrade' as const,
        label: `Upgraded ${charDef.name} to ${spec.title} (Rank ${nextRank})`,
        coinsDelta: -spec.coins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    if (!session.isGuest) scheduleDbSave();
    res.json({ profile: p, villainId, newPowerRank: nextRank, unlockedAchievements });
  });

  app.post('/api/economy/claim-villain-mission', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const missionId = typeof req.body?.missionId === 'string' ? req.body.missionId.trim() : '';
    const mission = VILLAIN_MISSION_MAP[missionId];
    if (!mission) {
      res.status(400).json({ error: 'Unknown villain mission.' });
      return;
    }
    const p = targetRecord.profile;
    if (!Array.isArray(p.completedVillainMissions)) p.completedVillainMissions = [];
    if (p.completedVillainMissions.includes(missionId)) {
      res.status(409).json({ error: 'Villain mission already claimed.' });
      return;
    }
    const progress = getVillainMissionProgress(p, mission);
    if (progress < mission.target) {
      res.status(400).json({ error: `Mission incomplete (${progress}/${mission.target}).` });
      return;
    }

    p.completedVillainMissions.push(missionId);
    p.coins += mission.rewardCoins;
    p.stats.villainMissionsCompleted = (p.stats.villainMissionsCompleted || 0) + 1;
    const rankRes = grantEvilReputationAndMilestones(p, mission.rewardReputation);

    const activeVillainId =
      CHARACTER_MAP[p.activeCharacterId]?.faction === 'villain'
        ? p.activeCharacterId
        : p.unlockedCharacters.find((id) => CHARACTER_MAP[id]?.faction === 'villain');
    if (activeVillainId) {
      if (!p.villainLevels) p.villainLevels = {};
      const resM = applyVillainMasteryXp(getVillainMastery(p, activeVillainId), mission.rewardVillainXp);
      p.villainLevels[activeVillainId] = resM.next;
    }

    p.transactions = [
      {
        id: `tx-vmis-${missionId}-${Date.now()}`,
        type: 'villain_mission' as const,
        label: `Villain Mission: ${mission.title}`,
        coinsDelta: mission.rewardCoins,
        timestamp: Date.now(),
      },
      ...(p.transactions || []),
    ].slice(0, 60);

    const xpResult = applyXpGainToProfile(p, Math.round(mission.rewardVillainXp * 0.65));
    targetRecord.profile = xpResult.profile;
    if (!session.isGuest) scheduleDbSave();
    res.json({
      profile: targetRecord.profile,
      missionId,
      evilRankUp: rankRes.rankedUpTo,
    });
  });

  app.get('/api/friends', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    const list: FriendStatus[] = targetRecord.profile.friends.map((fname) => {
      const lower = fname.toLowerCase();
      const online = onlineUsers.get(lower);
      const reg = db.users[lower]?.profile;
      return {
        username: reg?.username || fname,
        playerId: reg?.id,
        avatarId: reg?.avatarId || 'portal',
        avatarColor: reg?.avatarColor || '#38bdf8',
        online: Boolean(online),
        worldId: online?.worldId,
        worldName: online?.worldName,
        roomCode: online?.roomCode,
      };
    });
    res.json({ friends: list });
  });

  app.post('/api/friends/add', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const friendName = sanitizeUsername(req.body?.username);
    if (!friendName) {
      res.status(400).json({ error: 'Enter a valid username (2–20 chars).' });
      return;
    }
    if (friendName.toLowerCase() === session.username.toLowerCase()) {
      res.status(400).json({ error: 'You cannot add yourself as a friend.' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    const existsRegistered = db.users[friendName.toLowerCase()];
    const existsOnline = onlineUsers.get(friendName.toLowerCase());
    if (!existsRegistered && !existsOnline) {
      res.status(404).json({ error: `Player "${friendName}" not found.` });
      return;
    }

    const canonical = existsRegistered ? existsRegistered.profile.username : friendName;
    if (!targetRecord.profile.friends.some((f) => f.toLowerCase() === canonical.toLowerCase())) {
      targetRecord.profile.friends.push(canonical);
      if (!session.isGuest) scheduleDbSave();
    }
    res.json({ friends: targetRecord.profile.friends });
  });

  app.post('/api/friends/remove', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const friendName = sanitizeUsername(req.body?.username);
    if (!friendName) {
      res.status(400).json({ error: 'Valid username is required.' });
      return;
    }
    const targetRecord = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!targetRecord) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }
    targetRecord.profile.friends = targetRecord.profile.friends.filter(
      (f) => f.toLowerCase() !== friendName.toLowerCase()
    );
    if (!session.isGuest) scheduleDbSave();
    res.json({ friends: targetRecord.profile.friends });
  });

  app.get('/api/friends/invites', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const me = session.username.toLowerCase();
    const cutoff = Date.now() - 1000 * 60 * 60 * 24;
    const list = (db.invites || []).filter(
      (inv) => inv.toUsername.toLowerCase() === me && inv.createdAt >= cutoff
    );
    res.json({ invites: list });
  });

  app.post('/api/friends/invite', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const toName = sanitizeUsername(req.body?.username);
    const worldId = typeof req.body?.worldId === 'string' ? req.body.worldId : '';
    if (!toName || !worldId) {
      res.status(400).json({ error: 'Recipient username and worldId are required.' });
      return;
    }
    if (toName.toLowerCase() === session.username.toLowerCase()) {
      res.status(400).json({ error: 'You cannot invite yourself.' });
      return;
    }
    const world = db.worlds[worldId];
    if (!world) {
      res.status(404).json({ error: 'World not found.' });
      return;
    }
    const existsRegistered = db.users[toName.toLowerCase()];
    const existsOnline = onlineUsers.get(toName.toLowerCase());
    if (!existsRegistered && !existsOnline) {
      res.status(404).json({ error: `Player "${toName}" not found.` });
      return;
    }
    const canonicalTo = existsRegistered ? existsRegistered.profile.username : toName;
    if (!db.invites) db.invites = [];
    // Deduplicate existing invite from same sender to same recipient & world
    db.invites = db.invites.filter(
      (inv) =>
        !(
          inv.fromUsername.toLowerCase() === session.username.toLowerCase() &&
          inv.toUsername.toLowerCase() === canonicalTo.toLowerCase() &&
          inv.worldId === world.meta.id
        )
    );
    const invite: RoomInvite = {
      id: `inv-${crypto.randomUUID().slice(0, 10)}`,
      fromUsername: session.username,
      toUsername: canonicalTo,
      worldId: world.meta.id,
      worldName: world.meta.name,
      roomCode: world.meta.roomCode,
      mode: world.meta.mode,
      createdAt: Date.now(),
    };
    db.invites.push(invite);
    if (db.invites.length > 500) {
      db.invites = db.invites.slice(-500);
    }
    scheduleDbSave();
    pushToUserSockets(canonicalTo, { type: 'room:invite', invite });
    res.status(201).json({ invite });
  });

  app.post('/api/friends/invites/:id/dismiss', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const id = req.params.id;
    const me = session.username.toLowerCase();
    db.invites = (db.invites || []).filter(
      (inv) => !(inv.id === id && inv.toUsername.toLowerCase() === me)
    );
    scheduleDbSave();
    res.json({ ok: true });
  });

  app.get('/api/worlds', (_req, res) => {
    const publicWorlds = Object.values(db.worlds)
      .filter((w) => w.meta.isPublic)
      .map(getWorldMetaWithCounts)
      .sort((a, b) => b.activePlayers - a.activePlayers || b.updatedAt - a.updatedAt);
    res.json({ worlds: publicWorlds });
  });

  app.get('/api/worlds/mine', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const myWorlds = Object.values(db.worlds)
      .filter((w) => w.meta.ownerUsername.toLowerCase() === session.username.toLowerCase())
      .map(getWorldMetaWithCounts)
      .sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ worlds: myWorlds });
  });

  app.post('/api/worlds', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const rawName = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const name = rawName.slice(0, 36) || `${session.username}'s Multiverse`;
    const mode: GameMode = VALID_MODES.has(req.body?.mode) ? req.body.mode : 'superhero';
    const theme: WorldTheme = VALID_THEMES.has(req.body?.theme) ? req.body.theme : 'futuristic_city';
    const isPublic = req.body?.isPublic !== false;
    const seed =
      typeof req.body?.seed === 'number' && Number.isFinite(req.body.seed)
        ? Math.floor(Math.abs(req.body.seed)) % 999999
        : crypto.randomInt(1000, 999999);
    const biomeTheme =
      typeof req.body?.biomeTheme === 'string' && req.body.biomeTheme.trim()
        ? req.body.biomeTheme.trim().slice(0, 48)
        : THEME_LABELS[theme];

    let roomCode = generateRoomCode();
    const usedCodes = new Set(Object.values(db.worlds).map((w) => w.meta.roomCode));
    while (usedCodes.has(roomCode)) {
      roomCode = generateRoomCode();
    }

    const id = `wld-${crypto.randomUUID().slice(0, 8)}`;
    const now = Date.now();
    const world: StoredWorld = {
      meta: {
        id,
        name,
        roomCode,
        seed,
        mode,
        theme,
        isPublic,
        ownerUsername: session.username,
        biomeTheme,
        updatedAt: now,
      },
      deltas: {},
      chat: [
        {
          id: `sys-${now}`,
          username: 'System',
          text: `${session.username} created ${name} (${THEME_LABELS[theme]}, Code: ${roomCode}).`,
          timestamp: now,
          system: true,
        },
      ],
    };
    db.worlds[id] = world;
    scheduleDbSave();
    res.status(201).json({ world: getWorldMetaWithCounts(world) });
  });

  app.get('/api/worlds/code/:code', (req, res) => {
    const code = String(req.params.code || '').trim().toUpperCase();
    const found = Object.values(db.worlds).find((w) => w.meta.roomCode === code);
    if (!found) {
      res.status(404).json({ error: `No world found with room code "${code}".` });
      return;
    }
    res.json({ world: getWorldMetaWithCounts(found) });
  });

  app.get('/api/worlds/:id', (req, res) => {
    const session = verifyRequestSession(req);
    const world = db.worlds[req.params.id];
    if (!world) {
      res.status(404).json({ error: 'World not found.' });
      return;
    }
    if (!world.meta.isPublic && !session) {
      res.status(401).json({ error: 'Sign in required to access private rooms.' });
      return;
    }
    res.json({ world: getWorldMetaWithCounts(world) });
  });

  app.get('/api/worlds/:id/save', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const worldId = req.params.id;
    const record = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    const save = record?.saves?.[worldId] || null;
    res.json({ save });
  });

  app.post('/api/worlds/:id/save', (req, res) => {
    const session = verifyRequestSession(req);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    const worldId = req.params.id;
    const world = db.worlds[worldId];
    if (!world) {
      res.status(404).json({ error: 'World not found' });
      return;
    }

    const record = session.isGuest
      ? guestProfiles.get(session.userId)
      : db.users[session.username.toLowerCase()];
    if (!record) {
      res.status(404).json({ error: 'Profile not found' });
      return;
    }

    const body = req.body || {};
    if (Array.isArray(body.deltas)) {
      for (const d of body.deltas.slice(0, 5000)) {
        if (
          d &&
          typeof d.x === 'number' &&
          typeof d.y === 'number' &&
          typeof d.z === 'number' &&
          typeof d.b === 'number' &&
          d.y >= 0 &&
          d.y < 64
        ) {
          world.deltas[`${Math.floor(d.x)},${Math.floor(d.y)},${Math.floor(d.z)}`] = Math.max(
            0,
            Math.min(40, Math.floor(d.b))
          );
        }
      }
      world.meta.updatedAt = Date.now();
    }

    if (body.playerSave && typeof body.playerSave === 'object') {
      const ps = body.playerSave;
      record.saves[worldId] = {
        worldId,
        inventory: Array.isArray(ps.inventory) ? ps.inventory.slice(0, 40) : [],
        position: {
          x: Number(ps.position?.x) || 8,
          y: Number(ps.position?.y) || 26,
          z: Number(ps.position?.z) || 8,
        },
        health: Math.max(0, Math.min(300, Number(ps.health) || 100)),
        energy: Math.max(0, Math.min(100, Number(ps.energy) || 100)),
      };
    }

    if (!session.isGuest) {
      scheduleDbSave();
    }
    res.json({ ok: true, savedAt: Date.now() });
  });

  app.get('/download/netlify.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), '.data', 'the-ultimate-blockverse-io-netlify.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).send('Netlify bundle not built yet.');
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="the-ultimate-blockverse-io-netlify.zip"'
    );
    res.sendFile(zipPath);
  });

  app.get('/download/source.zip', (_req, res) => {
    const zipPath = path.resolve(process.cwd(), '.data', 'the-ultimate-blockverse-io-source.zip');
    if (!fs.existsSync(zipPath)) {
      res.status(404).send('Source bundle not built yet.');
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="the-ultimate-blockverse-io-source.zip"'
    );
    res.sendFile(zipPath);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    const distIndex = path.resolve(distDir, 'index.html');
    if (fs.existsSync(distIndex)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(distIndex);
      });
    } else {
      app.get('/', (_req, res) => {
        let activePlayers = 0;
        for (const r of rooms.values()) activePlayers += r.size;
        res.json({
          ok: true,
          service: 'THE ULTIMATE BLOCKVERSE .io',
          mode: 'backend-api-ws',
          healthEndpoint: '/api/health',
          websocketEndpoint: '/ws',
          activePlayers,
          activeRooms: rooms.size,
          registeredUsers: Object.keys(db.users).length,
        });
      });
      app.use((_req, res) => {
        res.status(404).json({ error: 'Endpoint not found. Check /api/health or connect via /ws.' });
      });
    }
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  function broadcastToRoom(worldId: string, payload: unknown, excludeUserId?: string) {
    const room = rooms.get(worldId);
    if (!room) return;
    const msg = JSON.stringify(payload);
    for (const [uid, client] of room.entries()) {
      if (excludeUserId && uid === excludeUserId) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.send(msg);
      }
    }
  }

  const heartbeatMap = new WeakMap<WebSocket, boolean>();
  const heartbeatInterval = setInterval(() => {
    for (const client of wss.clients) {
      if (heartbeatMap.get(client) === false) {
        client.terminate();
        continue;
      }
      heartbeatMap.set(client, false);
      if (client.readyState === WebSocket.OPEN) {
        client.ping();
      }
    }
  }, 30_000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  wss.on('connection', (ws) => {
    let activeClient: RoomClient | null = null;
    let trackedUsernameLower: string | null = null;
    heartbeatMap.set(ws, true);

    ws.on('pong', () => {
      heartbeatMap.set(ws, true);
    });

    const registerUserSocket = (username: string) => {
      const lower = username.toLowerCase();
      if (trackedUsernameLower && trackedUsernameLower !== lower) {
        userSockets.get(trackedUsernameLower)?.delete(ws);
      }
      trackedUsernameLower = lower;
      let set = userSockets.get(lower);
      if (!set) {
        set = new Set();
        userSockets.set(lower, set);
      }
      set.add(ws);
    };

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(rawData));
      } catch {
        return;
      }

      if (msg.type === 'ping') {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({ type: 'pong', ts: Date.now() }));
        }
        return;
      }

      if (msg.type === 'join_world') {
        const token = typeof msg.token === 'string' ? msg.token : '';
        const worldId = typeof msg.worldId === 'string' ? msg.worldId : '';
        const session = verifyTokenDirect(token);
        const world = db.worlds[worldId];
        if (!session || !world) {
          ws.send(JSON.stringify({ type: 'error', message: 'Invalid session or world.' }));
          return;
        }

        registerUserSocket(session.username);

        if (activeClient) {
          const prevRoom = rooms.get(activeClient.worldId);
          if (prevRoom && prevRoom.get(activeClient.userId)?.ws === ws) {
            prevRoom.delete(activeClient.userId);
            broadcastToRoom(activeClient.worldId, {
              type: 'player:left',
              playerId: activeClient.userId,
            });
          }
        }

        const suitId: SuitId =
          typeof msg.suitId === 'string' && VALID_SUITS.has(msg.suitId as SuitId)
            ? (msg.suitId as SuitId)
            : 'rookie';
        const characterId =
          typeof msg.characterId === 'string' && /^[a-z0-9_]{2,40}$/.test(msg.characterId)
            ? msg.characterId
            : '';
        const faction: Faction = msg.faction === 'villain' ? 'villain' : 'hero';

        const ownerProfile = session.isGuest
          ? guestProfiles.get(session.userId)?.profile
          : db.users[session.username.toLowerCase()]?.profile;

        const clientState: RemotePlayerState = {
          id: session.userId,
          username: session.username,
          x: 8,
          y: 26,
          z: 8,
          yaw: 0,
          pitch: 0,
          characterId,
          faction,
          suitId,
          activePower: null,
          isFlying: false,
          isMoving: false,
          shieldActive: false,
          scale: 1,
          transformForm: 'civilian',
          isSwimming: false,
          transformSeq: 0,
          playerLevel: ownerProfile?.level || 1,
          suitTier: characterId && ownerProfile?.suitTiers?.[characterId] ? ownerProfile.suitTiers[characterId] : 1,
          upgradeSeq: 0,
          activeCompanions: (ownerProfile?.activeCompanions || []).slice(0, MAX_ACTIVE_COMPANIONS),
          evilMode: false,
          evilRankLevel: getEvilRank(ownerProfile?.evilReputation || 0).rank,
        };

        activeClient = {
          ws,
          userId: session.userId,
          username: session.username,
          worldId,
          state: clientState,
        };

        let room = rooms.get(worldId);
        if (!room) {
          room = new Map();
          rooms.set(worldId, room);
        }
        const existingInRoom = room.get(session.userId);
        if (existingInRoom && existingInRoom.ws !== ws) {
          try {
            existingInRoom.ws.close(4001, 'Replaced by newer connection');
          } catch {
            // ignore
          }
        }
        room.set(session.userId, activeClient);
        onlineUsers.set(session.username.toLowerCase(), {
          worldId,
          worldName: world.meta.name,
          roomCode: world.meta.roomCode,
        });

        const deltasArray: BlockDelta[] = Object.entries(world.deltas).map(([key, b]) => {
          const [x, y, z] = key.split(',').map(Number);
          return { x, y, z, b };
        });

        const players: RemotePlayerState[] = [];
        for (const [uid, c] of room.entries()) {
          if (uid !== session.userId) players.push(c.state);
        }

        ws.send(
          JSON.stringify({
            type: 'world:init',
            world: getWorldMetaWithCounts(world),
            deltas: deltasArray,
            players,
            chat: world.chat.slice(-40),
            teamScore: getOrInitRoomScore(worldId),
          })
        );

        broadcastToRoom(
          worldId,
          { type: 'player:joined', player: clientState },
          session.userId
        );
        return;
      }

      if (!activeClient) return;

      if (msg.type === 'player:move') {
        const s = activeClient.state;
        if (typeof msg.x === 'number' && Number.isFinite(msg.x)) s.x = msg.x;
        if (typeof msg.y === 'number' && Number.isFinite(msg.y)) s.y = msg.y;
        if (typeof msg.z === 'number' && Number.isFinite(msg.z)) s.z = msg.z;
        if (typeof msg.yaw === 'number' && Number.isFinite(msg.yaw)) s.yaw = msg.yaw;
        if (typeof msg.pitch === 'number' && Number.isFinite(msg.pitch)) s.pitch = msg.pitch;
        if (typeof msg.suitId === 'string' && VALID_SUITS.has(msg.suitId as SuitId)) {
          s.suitId = msg.suitId as SuitId;
        }
        if (msg.characterId === '') {
          s.characterId = '';
        } else if (typeof msg.characterId === 'string' && /^[a-z0-9_]{2,40}$/.test(msg.characterId)) {
          s.characterId = msg.characterId;
        }
        if (msg.faction === 'hero' || msg.faction === 'villain') {
          s.faction = msg.faction;
        }
        if (typeof msg.scale === 'number' && Number.isFinite(msg.scale)) {
          s.scale = Math.max(0.35, Math.min(2.2, msg.scale));
        }
        s.isFlying = Boolean(msg.isFlying);
        s.isMoving = Boolean(msg.isMoving);
        s.shieldActive = Boolean(msg.shieldActive);
        s.isCrouching = Boolean(msg.isCrouching);
        s.isSwimming = Boolean(msg.isSwimming);
        if (typeof msg.transformSeq === 'number' && Number.isFinite(msg.transformSeq)) {
          s.transformSeq = Math.max(0, Math.floor(msg.transformSeq));
        }
        if (typeof msg.playerLevel === 'number' && Number.isFinite(msg.playerLevel)) {
          s.playerLevel = Math.max(1, Math.min(999, Math.floor(msg.playerLevel)));
        }
        if (typeof msg.suitTier === 'number' && Number.isFinite(msg.suitTier)) {
          s.suitTier = clampSuitTier(msg.suitTier);
        }
        if (typeof msg.upgradeSeq === 'number' && Number.isFinite(msg.upgradeSeq)) {
          s.upgradeSeq = Math.max(0, Math.floor(msg.upgradeSeq));
        }
        if (Array.isArray(msg.activeCompanions)) {
          // Enforce valid villain IDs and strict max active companion cap to prevent excessive NPC counts
          s.activeCompanions = Array.from(
            new Set(
              msg.activeCompanions.filter(
                (vid: unknown): vid is string =>
                  typeof vid === 'string' && Boolean(VILLAIN_COMPANION_MAP[vid])
              )
            )
          ).slice(0, MAX_ACTIVE_COMPANIONS);
        }
        s.activePower =
          typeof msg.activePower === 'string' && VALID_POWERS.has(msg.activePower as PowerId)
            ? (msg.activePower as PowerId)
            : null;

        if (
          msg.transformForm === 'civilian' ||
          msg.transformForm === 'hero' ||
          msg.transformForm === 'hulk'
        ) {
          s.transformForm = msg.transformForm;
        }
        if (msg.avatarAppearance && typeof msg.avatarAppearance === 'object') {
          const a = msg.avatarAppearance as Record<string, unknown>;
          const hex = (v: unknown, fb: string) =>
            typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v) ? v : fb;
          const validHair = new Set([
            'short',
            'spiky',
            'parted',
            'long',
            'bun',
            'mohawk',
            'bald',
          ]);
          const validFace = new Set([
            'classic',
            'smile',
            'determined',
            'cool',
            'surprised',
            'beard',
          ]);
          const hairStyle =
            typeof a.hairStyle === 'string' && validHair.has(a.hairStyle)
              ? (a.hairStyle as NonNullable<RemotePlayerState['avatarAppearance']>['hairStyle'])
              : 'short';
          const faceStyle =
            typeof a.faceStyle === 'string' && validFace.has(a.faceStyle)
              ? (a.faceStyle as NonNullable<RemotePlayerState['avatarAppearance']>['faceStyle'])
              : 'classic';
          s.avatarAppearance = {
            skinTone: hex(a.skinTone, '#d29c72'),
            hairStyle,
            hairColor: hex(a.hairColor, '#3f2618'),
            eyeColor: hex(a.eyeColor, '#2563eb'),
            faceStyle,
            shirtColor: hex(a.shirtColor, '#0ea5a4'),
            pantsColor: hex(a.pantsColor, '#3b4cca'),
            shoeColor: hex(a.shoeColor, '#334155'),
          };
        }
        if (msg.vehicleId === null) {
          s.vehicleId = null;
          s.vehicleSpeed = 0;
        } else if (typeof msg.vehicleId === 'string' && /^[a-z0-9_]{2,32}$/.test(msg.vehicleId)) {
          s.vehicleId = msg.vehicleId;
          s.vehicleSpeed =
            typeof msg.vehicleSpeed === 'number' && Number.isFinite(msg.vehicleSpeed)
              ? Math.max(-60, Math.min(120, msg.vehicleSpeed))
              : 0;
        }
        if (msg.activePetSpecies === null) {
          s.activePetSpecies = null;
          s.activePetName = null;
          s.activePetCollar = null;
        } else if (
          msg.activePetSpecies === 'wolf' ||
          msg.activePetSpecies === 'sheep' ||
          msg.activePetSpecies === 'pig' ||
          msg.activePetSpecies === 'chicken'
        ) {
          s.activePetSpecies = msg.activePetSpecies;
          s.activePetName =
            typeof msg.activePetName === 'string'
              ? msg.activePetName.trim().slice(0, 24) || null
              : null;
          s.activePetCollar =
            typeof msg.activePetCollar === 'string' && /^#[0-9a-fA-F]{6}$/.test(msg.activePetCollar)
              ? msg.activePetCollar
              : '#3b82f6';
        }
        if (
          msg.shieldState === 'none' ||
          msg.shieldState === 'equipped' ||
          msg.shieldState === 'blocking' ||
          msg.shieldState === 'thrown'
        ) {
          s.shieldState = msg.shieldState;
        }
        if (typeof msg.evilMode === 'boolean') {
          s.evilMode = msg.evilMode;
        }
        if (typeof msg.evilRankLevel === 'number' && Number.isFinite(msg.evilRankLevel)) {
          s.evilRankLevel = Math.max(1, Math.min(6, Math.floor(msg.evilRankLevel)));
        }

        broadcastToRoom(
          activeClient.worldId,
          { type: 'player:moved', player: s },
          activeClient.userId
        );
        return;
      }

      if (msg.type === 'block:update') {
        const world = db.worlds[activeClient.worldId];
        if (!world) return;
        const x = Math.floor(Number(msg.x));
        const y = Math.floor(Number(msg.y));
        const z = Math.floor(Number(msg.z));
        const b = Math.floor(Number(msg.b));
        if (
          !Number.isFinite(x) ||
          !Number.isFinite(y) ||
          !Number.isFinite(z) ||
          !Number.isFinite(b) ||
          y < 0 ||
          y >= 64 ||
          b < 0 ||
          b > 40
        ) {
          return;
        }
        world.deltas[`${x},${y},${z}`] = b;
        world.meta.updatedAt = Date.now();
        scheduleDbSave();

        broadcastToRoom(
          activeClient.worldId,
          { type: 'block:updated', x, y, z, b, actorId: activeClient.userId },
          activeClient.userId
        );
        return;
      }

      if (msg.type === 'power:fx') {
        const powerId = msg.powerId;
        if (typeof powerId !== 'string' || !VALID_POWERS.has(powerId as PowerId)) return;
        broadcastToRoom(
          activeClient.worldId,
          {
            type: 'power:fx',
            actorId: activeClient.userId,
            powerId,
            origin: msg.origin,
            target: msg.target,
          },
          activeClient.userId
        );
        return;
      }

      if (msg.type === 'pvp:hit') {
        const targetId = typeof msg.targetPlayerId === 'string' ? msg.targetPlayerId : '';
        const damage = Math.max(1, Math.min(80, Math.floor(Number(msg.damage) || 20)));
        const room = rooms.get(activeClient.worldId);
        const targetClient = room?.get(targetId);
        if (targetClient && targetClient.ws.readyState === WebSocket.OPEN) {
          targetClient.ws.send(
            JSON.stringify({
              type: 'pvp:damaged',
              attackerName: activeClient.username,
              damage,
            })
          );
          const score = getOrInitRoomScore(activeClient.worldId);
          if (activeClient.state.faction === 'hero') score.heroScore += 1;
          else score.villainScore += 1;
          broadcastToRoom(activeClient.worldId, { type: 'team:state', teamScore: score });
        }
        return;
      }

      if (msg.type === 'team:mission') {
        const inc = Math.max(1, Math.min(10, Math.floor(Number(msg.increment) || 1)));
        const score = getOrInitRoomScore(activeClient.worldId);
        score.teamMissionProgress += inc;
        if (score.teamMissionProgress >= score.teamMissionTarget) {
          score.teamMissionProgress = 0;
          score.teamMissionTarget += 20;
        }
        broadcastToRoom(activeClient.worldId, { type: 'team:state', teamScore: score });
        return;
      }

      if (msg.type === 'chat:send') {
        const world = db.worlds[activeClient.worldId];
        if (!world) return;
        const rawText = typeof msg.text === 'string' ? msg.text.trim() : '';
        if (!rawText || rawText.length > 220) return;

        const chatMsg: ChatMessage = {
          id: `msg-${Date.now()}-${crypto.randomInt(1000, 9999)}`,
          username: activeClient.username,
          text: rawText,
          timestamp: Date.now(),
        };
        world.chat.push(chatMsg);
        if (world.chat.length > 60) {
          world.chat = world.chat.slice(-60);
        }
        scheduleDbSave();

        broadcastToRoom(activeClient.worldId, {
          type: 'chat:message',
          message: chatMsg,
        });
      }
    });

    ws.on('close', () => {
      if (trackedUsernameLower) {
        const set = userSockets.get(trackedUsernameLower);
        if (set) {
          set.delete(ws);
          if (set.size === 0) userSockets.delete(trackedUsernameLower);
        }
      }
      if (!activeClient) return;
      const room = rooms.get(activeClient.worldId);
      // Only remove if this exact socket is still the active entry (guards against reconnect race)
      if (room && room.get(activeClient.userId)?.ws === ws) {
        room.delete(activeClient.userId);
        if (room.size === 0) {
          rooms.delete(activeClient.worldId);
        } else {
          broadcastToRoom(activeClient.worldId, {
            type: 'player:left',
            playerId: activeClient.userId,
          });
        }
        onlineUsers.delete(activeClient.username.toLowerCase());
      }
    });
  });

  const flushAndExit = () => {
    if (saveTimer) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    saveDbSync(db);
    process.exit(0);
  };
  process.once('SIGTERM', flushAndExit);
  process.once('SIGINT', flushAndExit);

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`THE ULTIMATE BLOCKVERSE .io server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
