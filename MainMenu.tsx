import { useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Gem,
  Globe,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  Play,
  Plus,
  Server,
  Shield,
  Sparkles,
  Swords,
  Trophy,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import type {
  AvatarAppearance,
  Faction,
  GameMode,
  PlayerProfile,
  RoomInvite,
  TransformForm,
  WorldMeta,
  WorldTheme,
} from '../shared/types.ts';
import { CHARACTERS, CHARACTER_MAP } from '../game/characters.ts';
import { POWER_LIST, xpForNextLevel } from '../game/powers.ts';
import {
  checkServerHealth,
  getCustomServerUrl,
  isStaticOfflineMode,
  setCustomServerUrl,
} from '../services/api.ts';
import { HeroPreview3D } from './HeroPreview3D.tsx';
import { getCharacterSuitTier } from '../shared/progression.ts';
import { getEvilRank } from '../shared/evilSystem.ts';
import { PlayerAvatar } from './PlayerAvatar.tsx';
import type { ActiveModalType } from './Modals.tsx';

const MODES: { id: GameMode; label: string }[] = [
  { id: 'creative', label: 'Creative' },
  { id: 'survival', label: 'Survival' },
  { id: 'superhero', label: 'Superhero Story' },
  { id: 'villain', label: 'Villain Story' },
  { id: 'heroes_vs_villains', label: 'Heroes vs Villains' },
  { id: 'multiplayer', label: 'Multiplayer' },
  { id: 'boss_battle', label: 'Boss Battle' },
  { id: 'free_roam', label: 'Free Roam' },
  { id: 'team_missions', label: 'Team Missions' },
];

const THEMES: { id: WorldTheme; label: string }[] = [
  { id: 'futuristic_city', label: 'Futuristic Superhero City' },
  { id: 'alien_planet', label: 'Alien Planet' },
  { id: 'secret_lab', label: 'Secret Laboratory' },
  { id: 'magical_kingdom', label: 'Ancient Magical Kingdom' },
  { id: 'frozen_world', label: 'Frozen World' },
  { id: 'space_station', label: 'Space Station' },
  { id: 'villain_base', label: 'Underground Villain Base' },
  { id: 'cosmic_dimension', label: 'Cosmic Dimension' },
];

interface MainMenuProps {
  profile: PlayerProfile | null;
  authChecking?: boolean;
  recoveryKeyBanner?: string | null;
  onDismissRecoveryKey?: () => void;
  invites?: RoomInvite[];
  onAcceptInvite?: (invite: RoomInvite) => void;
  onDismissInvite?: (inviteId: string) => void;
  publicWorlds: WorldMeta[];
  myWorlds: WorldMeta[];
  selectedMode: GameMode;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onSelectMode: (mode: GameMode) => void;
  onSelectFaction: (faction: Faction) => void;
  onAuthRegister: (username: string, password: string, email?: string) => Promise<void>;
  onAuthLogin: (username: string, password: string) => Promise<void>;
  onAuthRecover: (username: string, recoveryCode: string, newPassword: string) => Promise<void>;
  onAuthGuest: (username?: string) => Promise<void>;
  onLogout: () => void;
  onJoinWorld: (world: WorldMeta, modeOverride?: GameMode) => void;
  onCreateWorld: (params: {
    name: string;
    mode: GameMode;
    theme: WorldTheme;
    isPublic: boolean;
  }) => Promise<void>;
  onJoinByCode: (code: string) => Promise<void>;
  onOpenModal: (modal: ActiveModalType) => void;
  onRefreshWorlds: () => void;
  onServerConnected?: () => void;
  avatarAppearance?: AvatarAppearance;
  transformForm?: TransformForm;
}

export function MainMenu({
  profile,
  authChecking = false,
  recoveryKeyBanner,
  onDismissRecoveryKey,
  invites = [],
  onAcceptInvite,
  onDismissInvite,
  publicWorlds,
  myWorlds,
  selectedMode,
  isFullscreen,
  onToggleFullscreen,
  onSelectMode,
  onSelectFaction,
  onAuthRegister,
  onAuthLogin,
  onAuthRecover,
  onAuthGuest,
  onLogout,
  onJoinWorld,
  onCreateWorld,
  onJoinByCode,
  onOpenModal,
  onRefreshWorlds,
  onServerConnected,
  avatarAppearance,
  transformForm = 'civilian',
}: MainMenuProps) {
  const [authTab, setAuthTab] = useState<'guest' | 'login' | 'register' | 'recover'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [email, setEmail] = useState('');
  const [recoveryCodeInput, setRecoveryCodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);

  const [showServerConfig, setShowServerConfig] = useState(false);
  const [serverUrlInput, setServerUrlInput] = useState(() => getCustomServerUrl());
  const [serverStatusMsg, setServerStatusMsg] = useState<string | null>(null);
  const [serverTesting, setServerTesting] = useState(false);

  const [worldTab, setWorldTab] = useState<'public' | 'mine' | 'create'>('public');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [codeError, setCodeError] = useState<string | null>(null);

  const [newWorldName, setNewWorldName] = useState('');
  const [newWorldMode, setNewWorldMode] = useState<GameMode>('superhero');
  const [newWorldTheme, setNewWorldTheme] = useState<WorldTheme>('futuristic_city');
  const [newWorldPublic, setNewWorldPublic] = useState(true);
  const [creatingWorld, setCreatingWorld] = useState(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (authTab === 'register') {
      if (username.trim().length < 2 || username.trim().length > 20) {
        setAuthError('Username must be 2–20 characters.');
        return;
      }
      if (password.length < 6) {
        setAuthError('Password must be at least 6 characters.');
        return;
      }
      if (confirmPassword && password !== confirmPassword) {
        setAuthError('Passwords do not match.');
        return;
      }
    }
    if (authTab === 'recover') {
      if (password.length < 6) {
        setAuthError('New password must be at least 6 characters.');
        return;
      }
      if (!recoveryCodeInput.trim()) {
        setAuthError('Enter your recovery key (e.g. BV-XXXX-XXXX-XXXX).');
        return;
      }
    }
    setAuthLoading(true);
    try {
      if (authTab === 'guest') {
        await onAuthGuest(username.trim() || undefined);
      } else if (authTab === 'login') {
        await onAuthLogin(username.trim(), password);
      } else if (authTab === 'register') {
        await onAuthRegister(username.trim(), password, email.trim() || undefined);
      } else {
        await onAuthRecover(username.trim(), recoveryCodeInput.trim(), password);
      }
      setPassword('');
      setConfirmPassword('');
      setRecoveryCodeInput('');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Authentication failed';
      setAuthError(msg);
      if (isStaticOfflineMode()) setShowServerConfig(true);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveServerUrl = async () => {
    setServerTesting(true);
    setServerStatusMsg(null);
    try {
      const saved = setCustomServerUrl(serverUrlInput);
      setServerUrlInput(saved);
      const info = await checkServerHealth(saved || undefined);
      setServerStatusMsg(
        `Connected! API & ${info.wsOk ? 'WebSocket multiplayer' : 'REST (WS unavailable)'} live · ${info.activePlayers} online · ${info.activeRooms} active room(s).`
      );
      setAuthError(null);
      if (onServerConnected) {
        onServerConnected();
      } else {
        onRefreshWorlds();
      }
    } catch (err) {
      setServerStatusMsg(err instanceof Error ? err.message : 'Unable to reach server.');
    } finally {
      setServerTesting(false);
    }
  };

  const handleCodeJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCodeInput.trim()) return;
    setCodeError(null);
    try {
      await onJoinByCode(roomCodeInput.trim());
    } catch (err) {
      setCodeError(err instanceof Error ? err.message : 'Room code not found');
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingWorld(true);
    try {
      await onCreateWorld({
        name: newWorldName.trim() || `${profile?.username || 'Hero'}'s Multiverse`,
        mode: newWorldMode,
        theme: newWorldTheme,
        isPublic: newWorldPublic,
      });
      setNewWorldName('');
    } finally {
      setCreatingWorld(false);
    }
  };

  const primaryWorld = publicWorlds[0];
  const unlockedActiveId =
    profile?.activeCharacterId &&
    profile.unlockedCharacters.includes(profile.activeCharacterId)
      ? profile.activeCharacterId
      : '';
  const activeChar = unlockedActiveId ? CHARACTER_MAP[unlockedActiveId] : undefined;
  const showingSuit = Boolean(activeChar && transformForm !== 'civilian');

  return (
    <div className="w-full h-full bg-[#070a11] text-slate-100 flex flex-col overflow-y-auto custom-scroll">
      {/* Top 3-Zone Header */}
      <header className="w-full border-b border-sky-400/15 bg-[#080d1a] px-4 sm:px-6 py-3 flex items-center justify-between gap-4 shrink-0">
        <a
          href="/"
          aria-label="THE ULTIMATE BLOCKVERSE .io Home"
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 group"
        >
          <img
            src="/logo-icon.png"
            alt="THE ULTIMATE BLOCKVERSE .io voxel portal emblem"
            width={36}
            height={36}
            referrerPolicy="no-referrer"
            className="w-9 h-9 rounded-lg border border-sky-400/40 shadow-md object-cover"
          />
          <span className="font-display text-lg sm:text-xl font-bold tracking-wider text-white">
            THE ULTIMATE{' '}
            <span className="bg-gradient-to-r from-sky-300 via-blue-400 to-purple-400 bg-clip-text text-transparent">
              BLOCKVERSE
            </span>{' '}
            <span className="text-sky-400">.io</span>
          </span>
        </a>

        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-slate-300">
          <button
            onClick={() => profile && onOpenModal('characters')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            {CHARACTERS.length} Heroes &amp; Villains
          </button>
          <button
            onClick={() => profile && onOpenModal('villain_hq')}
            disabled={!profile}
            className="hover:text-rose-300 text-rose-300 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40 flex items-center gap-1"
          >
            <Crown className="w-3.5 h-3.5" />
            Villain HQ
          </button>
          <button
            onClick={() => profile && onOpenModal('gauntlet')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Infinity Gauntlet
          </button>
          <button
            onClick={() => profile && onOpenModal('powers')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Powers
          </button>
          <button
            onClick={() => profile && onOpenModal('weapons')}
            disabled={!profile}
            className="hover:text-amber-300 text-amber-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Weapon Gallery (66)
          </button>
          <button
            onClick={() => profile && onOpenModal('missions')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Missions
          </button>
          <button
            onClick={() => profile && onOpenModal('avatar')}
            disabled={!profile}
            className="hover:text-sky-300 text-sky-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Avatar
          </button>
          <button
            onClick={() => profile && onOpenModal('vehicles')}
            disabled={!profile}
            className="hover:text-cyan-300 text-cyan-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Garage (8)
          </button>
          <button
            onClick={() => profile && onOpenModal('pets')}
            disabled={!profile}
            className="hover:text-emerald-300 text-emerald-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Pets
          </button>
          <button
            onClick={() => profile && onOpenModal('level')}
            disabled={!profile}
            className="hover:text-amber-300 text-amber-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Lv.{profile?.level ?? 1} XP
          </button>
          <button
            onClick={() => profile && onOpenModal('workshop')}
            disabled={!profile}
            className="hover:text-cyan-300 text-cyan-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Suit Lab
          </button>
          <button
            onClick={() => profile && onOpenModal('villains')}
            disabled={!profile}
            className="hover:text-rose-300 text-rose-200/90 transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Villain Shop
          </button>
          <button
            onClick={() => profile && onOpenModal('friends')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Friends
          </button>
          <button
            onClick={() => profile && onOpenModal('settings')}
            disabled={!profile}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 disabled:opacity-40"
          >
            Settings
          </button>
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            onClick={onToggleFullscreen}
            title={isFullscreen ? 'Exit Full Screen' : 'Full Screen'}
            className={`px-3 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap transition-colors ${
              isFullscreen
                ? 'bg-cyan-500 text-slate-950'
                : 'bg-white/10 hover:bg-white/15 text-slate-200'
            }`}
          >
            {isFullscreen ? (
              <Minimize2 className="w-3.5 h-3.5" />
            ) : (
              <Maximize2 className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
          </button>
          {profile ? (
            <div className="flex items-center gap-2.5">
              <button
                onClick={() => onOpenModal('settings')}
                title="Edit Profile & Avatar"
                className="flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-white/10 transition-colors"
              >
                <PlayerAvatar
                  username={profile.username}
                  avatarId={profile.avatarId}
                  avatarColor={profile.avatarColor}
                  avatarUrl={profile.avatarUrl}
                  size="sm"
                />
                <span className="text-xs text-slate-200 font-mono-num hidden sm:inline">
                  {profile.username} · Lv.{profile.level} · {profile.coins}c
                </span>
              </button>
              <button
                onClick={onLogout}
                className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1.5 whitespace-nowrap"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          ) : (
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {authChecking ? 'Restoring session...' : 'Sign in or play as Guest'}
            </span>
          )}
        </div>
      </header>

      {/* Main Content Grid */}
      <main className="flex-1 w-full px-6 sm:px-8 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Launch Banner + 8 Worlds Browser */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          <section className="relative overflow-hidden p-5 sm:p-6 rounded-xl bg-gradient-to-br from-[#0b1226] via-[#0e1530] to-[#130f2b] border border-sky-400/25 flex flex-col xl:flex-row xl:items-center justify-between gap-6 shadow-xl">
            <div className="space-y-3 max-w-2xl relative z-10">
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <img
                  src="/logo-highres.jpg"
                  alt="THE ULTIMATE BLOCKVERSE .io official 3D voxel portal game logo"
                  width={260}
                  height={146}
                  referrerPolicy="no-referrer"
                  className="w-48 sm:w-56 aspect-video rounded-lg border border-sky-400/35 shadow-lg object-cover shrink-0"
                />
                <div className="space-y-1">
                  <div className="text-[11px] font-semibold text-sky-300 tracking-wider uppercase">
                    3D Voxel Sandbox · {CHARACTERS.length} Heroes &amp; Villains · 6 Cosmic Stones
                  </div>
                  <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight leading-tight">
                    THE ULTIMATE BLOCKVERSE <span className="text-sky-400">.io</span>
                  </h1>
                </div>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Welcome to THE ULTIMATE BLOCKVERSE .io, an immersive 3D voxel sandbox adventure where
                creativity has no limits. Explore vast worlds, build incredible structures, mine
                resources, craft tools, survive challenging environments and discover extraordinary
                dimensions. Unlock unique powers, complete adventures and create unforgettable
                experiences with friends in multiplayer.
              </p>

              {/* 9 Game Modes Selector */}
              <div className="flex flex-wrap items-center gap-1.5 pt-1">
                {MODES.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => onSelectMode(m.id)}
                    className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      selectedMode === m.id
                        ? 'bg-gradient-to-r from-sky-400 to-purple-500 text-slate-950 font-bold'
                        : 'bg-slate-900/85 border border-white/10 text-slate-300 hover:text-white hover:border-sky-400/40'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {profile && primaryWorld ? (
              <div className="flex flex-col gap-2.5 shrink-0 relative z-10">
                <button
                  onClick={() => onJoinWorld(primaryWorld, selectedMode)}
                  className="px-7 py-4 rounded-xl bg-gradient-to-r from-sky-400 via-blue-500 to-purple-500 hover:from-sky-300 hover:to-purple-400 text-white font-display text-lg font-bold flex items-center justify-center gap-2.5 shadow-lg transition-all whitespace-nowrap"
                >
                  <Play className="w-5 h-5 fill-current" />
                  Enter Blockverse
                </button>
                <div className="flex gap-2">
                  <button
                    onClick={() => onSelectFaction('hero')}
                    className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      profile.faction === 'hero'
                        ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300'
                        : 'bg-slate-900 border-white/10 text-slate-400'
                    }`}
                  >
                    Hero Team
                  </button>
                  <button
                    onClick={() => onSelectFaction('villain')}
                    className={`flex-1 px-3 py-2 rounded-lg text-xs font-semibold border transition-colors ${
                      profile.faction === 'villain'
                        ? 'bg-rose-500/20 border-rose-400 text-rose-300'
                        : 'bg-slate-900 border-white/10 text-slate-400'
                    }`}
                  >
                    Villain Team
                  </button>
                </div>
              </div>
            ) : null}
          </section>

          {recoveryKeyBanner && (
            <section className="p-4 rounded-xl bg-amber-500/15 border border-amber-400/50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-bold text-amber-300 uppercase tracking-wider">
                  Save Your Password Recovery Key (Shown Once)
                </div>
                <p className="text-xs text-slate-200">
                  Keep this key safe — you can use it to reset your password if you ever forget it:
                </p>
                <div className="font-mono-num text-sm font-bold text-white bg-slate-950/80 border border-amber-400/40 rounded px-3 py-1.5 inline-block">
                  {recoveryKeyBanner}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(recoveryKeyBanner).catch(() => {});
                    setCopiedKey(true);
                    window.setTimeout(() => setCopiedKey(false), 2000);
                  }}
                  className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold flex items-center gap-1.5"
                >
                  {copiedKey ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copiedKey ? 'Copied!' : 'Copy Key'}
                </button>
                {onDismissRecoveryKey && (
                  <button
                    onClick={onDismissRecoveryKey}
                    className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200"
                    aria-label="Dismiss recovery key"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </section>
          )}

          {profile && invites.length > 0 && (
            <section className="p-4 rounded-xl bg-cyan-500/10 border border-cyan-400/40 space-y-2.5">
              <div className="text-xs font-bold text-cyan-300 uppercase tracking-wider flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5" />
                Squad Invitations ({invites.length})
              </div>
              <div className="space-y-2">
                {invites.map((inv) => (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-950/70 border border-white/10"
                  >
                    <div className="text-xs text-slate-200">
                      <span className="font-bold text-white">{inv.fromUsername}</span> invited you to{' '}
                      <span className="font-semibold text-cyan-300">{inv.worldName}</span>{' '}
                      <span className="font-mono-num text-slate-400">({inv.roomCode})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {onAcceptInvite && (
                        <button
                          onClick={() => onAcceptInvite(inv)}
                          className="px-3 py-1 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-semibold"
                        >
                          Join Room
                        </button>
                      )}
                      {onDismissInvite && (
                        <button
                          onClick={() => onDismissInvite(inv.id)}
                          className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-xs text-slate-300"
                        >
                          Dismiss
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {!profile ? (
            <section className="p-6 rounded-xl bg-[#0d1424] border border-white/10 space-y-5">
              <div className="flex items-center justify-between flex-wrap gap-3">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    {authTab === 'register'
                      ? 'Create Account'
                      : authTab === 'recover'
                      ? 'Reset Password'
                      : authTab === 'guest'
                      ? 'Quick Guest Play'
                      : 'Sign In to THE ULTIMATE BLOCKVERSE .io'}
                  </h2>
                  <p className="text-xs text-slate-400">
                    {authTab === 'recover'
                      ? 'Use the recovery key generated when you created your account.'
                      : `Save your ${CHARACTERS.length} heroes & villains, avatar, per-armour Infinity Stones, worlds, and friends across devices.`}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                  {(['login', 'register', 'guest', 'recover'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setAuthTab(t);
                        setAuthError(null);
                      }}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                        authTab === t
                          ? 'bg-cyan-500 text-slate-950'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {t === 'guest'
                        ? 'Guest'
                        : t === 'login'
                        ? 'Sign In'
                        : t === 'register'
                        ? 'Sign Up'
                        : 'Recover'}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={authTab === 'guest' ? 'Hero nickname (optional)' : 'Username (2–20 chars)'}
                    required={authTab !== 'guest'}
                    autoComplete="username"
                    maxLength={20}
                    className="px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                  />

                  {authTab === 'register' && (
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email (optional)"
                      autoComplete="email"
                      maxLength={120}
                      className="px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  )}

                  {authTab === 'recover' && (
                    <input
                      type="text"
                      value={recoveryCodeInput}
                      onChange={(e) => setRecoveryCodeInput(e.target.value.toUpperCase())}
                      placeholder="Recovery Key (BV-XXXX-...)"
                      required
                      className="px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  )}

                  {authTab !== 'guest' && (
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={authTab === 'recover' ? 'New password (min 6 chars)' : 'Password (min 6 chars)'}
                      required
                      minLength={authTab === 'login' ? 1 : 6}
                      autoComplete={authTab === 'login' ? 'current-password' : 'new-password'}
                      className="px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  )}

                  {authTab === 'register' && (
                    <input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Confirm password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      className="px-4 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  )}

                  {authTab === 'guest' && (
                    <div className="px-4 py-2.5 rounded-lg bg-slate-950/60 border border-white/10 text-xs text-slate-400 flex items-center">
                      {isStaticOfflineMode()
                        ? 'Offline solo play (no server connected)'
                        : 'Instant online multiplayer session'}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={authLoading || authChecking}
                    className="px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                  >
                    <UserCheck className="w-4 h-4" />
                    {authLoading
                      ? 'Connecting...'
                      : authTab === 'guest'
                      ? 'Enter as Guest'
                      : authTab === 'login'
                      ? 'Sign In'
                      : authTab === 'register'
                      ? 'Create Account'
                      : 'Reset & Sign In'}
                  </button>
                </div>
              </form>

              {authError && (
                <div className="p-3 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <span>{authError}</span>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {authTab === 'login' && !isStaticOfflineMode() && (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('register');
                          setAuthError(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold whitespace-nowrap"
                      >
                        New player? Switch to Sign Up
                      </button>
                    )}
                    {isStaticOfflineMode() && (
                      <button
                        type="button"
                        onClick={() => {
                          setAuthTab('guest');
                          setAuthError(null);
                        }}
                        className="px-2.5 py-1 rounded-md bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold whitespace-nowrap"
                      >
                        Play Solo as Guest
                      </button>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-1 border-t border-white/5 text-xs text-slate-400">
                <span>
                  {isStaticOfflineMode()
                    ? 'Static host detected — connect a backend server for accounts & online multiplayer.'
                    : 'Secure scrypt password auth & real-time WebSocket server ready.'}
                </span>
                <button
                  type="button"
                  onClick={() => setShowServerConfig((v) => !v)}
                  className="text-sky-400 hover:text-sky-300 flex items-center gap-1 whitespace-nowrap"
                >
                  <Server className="w-3.5 h-3.5" />
                  Server URL
                </button>
              </div>

              {showServerConfig && (
                <div className="p-3.5 rounded-lg bg-slate-950/80 border border-sky-400/25 space-y-2">
                  <div className="text-xs font-semibold text-sky-300">
                    Online Multiplayer Server URL (For Netlify / Split Hosting)
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={serverUrlInput}
                      onChange={(e) => setServerUrlInput(e.target.value)}
                      placeholder="https://your-blockverse-server.onrender.com (blank = same host)"
                      className="flex-1 px-3 py-2 rounded-lg bg-slate-900 border border-white/15 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={serverTesting}
                      onClick={handleSaveServerUrl}
                      className="px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                    >
                      {serverTesting ? 'Testing...' : 'Test & Connect'}
                    </button>
                  </div>
                  {serverStatusMsg && (
                    <div className="text-[11px] text-slate-300">{serverStatusMsg}</div>
                  )}
                </div>
              )}
            </section>
          ) : (
            <section className="p-6 rounded-xl bg-[#0d1424] border border-white/10 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-1 p-1 bg-slate-900 rounded-lg border border-white/10">
                  <button
                    onClick={() => {
                      setWorldTab('public');
                      onRefreshWorlds();
                    }}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      worldTab === 'public'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Multiverse Worlds ({publicWorlds.length})
                  </button>
                  <button
                    onClick={() => {
                      setWorldTab('mine');
                      onRefreshWorlds();
                    }}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
                      worldTab === 'mine'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    My Worlds ({myWorlds.length})
                  </button>
                  <button
                    onClick={() => setWorldTab('create')}
                    className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap flex items-center gap-1 ${
                      worldTab === 'create'
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create World
                  </button>
                </div>

                <form onSubmit={handleCodeJoin} className="flex items-center gap-2">
                  <div className="relative">
                    <KeyRound className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={roomCodeInput}
                      onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                      placeholder="Code (e.g. METR01)"
                      maxLength={8}
                      className="pl-8 pr-3 py-1.5 w-44 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono-num text-white placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white whitespace-nowrap"
                  >
                    Join Code
                  </button>
                </form>
              </div>
              {codeError && <div className="text-xs text-rose-400">{codeError}</div>}

              {worldTab === 'create' ? (
                <form onSubmit={handleCreateSubmit} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">World Name</label>
                    <input
                      type="text"
                      value={newWorldName}
                      onChange={(e) => setNewWorldName(e.target.value)}
                      placeholder={`${profile.username}'s Citadel`}
                      maxLength={36}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">World Environment (8 Themes)</label>
                    <select
                      value={newWorldTheme}
                      onChange={(e) => setNewWorldTheme(e.target.value as WorldTheme)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                    >
                      {THEMES.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Default Game Mode</label>
                    <select
                      value={newWorldMode}
                      onChange={(e) => setNewWorldMode(e.target.value as GameMode)}
                      className="w-full px-3.5 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-sm text-white focus:outline-none focus:border-cyan-400"
                    >
                      {MODES.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setNewWorldPublic(!newWorldPublic)}
                      className={`px-4 py-2.5 rounded-lg text-xs font-semibold border flex items-center gap-2 ${
                        newWorldPublic
                          ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                          : 'bg-slate-900 border-white/15 text-slate-300'
                      }`}
                    >
                      {newWorldPublic ? <Globe className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                      {newWorldPublic ? 'Public' : 'Private'}
                    </button>
                    <button
                      type="submit"
                      disabled={creatingWorld}
                      className="px-5 py-2.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-semibold text-sm transition-colors"
                    >
                      {creatingWorld ? 'Generating...' : 'Create & Launch'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {(worldTab === 'public' ? publicWorlds : myWorlds).map((w) => (
                    <div
                      key={w.id}
                      className="p-4 rounded-lg bg-slate-900/90 border border-white/10 flex flex-col justify-between gap-3 hover:border-cyan-400/40 transition-colors"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="font-display font-bold text-sm text-white truncate">
                            {w.name}
                          </h3>
                          <span className="font-mono-num text-[11px] text-cyan-400 shrink-0">
                            {w.roomCode}
                          </span>
                        </div>
                        <div className="text-xs text-amber-300/90 mt-1 truncate">
                          {w.biomeTheme}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 font-mono-num">
                          {w.mode.replaceAll('_', ' ')} · {w.activePlayers} online · {w.blockEditCount} edits
                        </div>
                      </div>
                      <button
                        onClick={() => onJoinWorld(w)}
                        className="w-full py-2 rounded-lg bg-white/10 hover:bg-amber-500 hover:text-slate-950 text-xs font-semibold text-white transition-colors"
                      >
                        Enter World
                      </button>
                    </div>
                  ))}
                  {worldTab === 'mine' && myWorlds.length === 0 && (
                    <div className="col-span-full py-8 text-center text-sm text-slate-400">
                      You haven't created any custom worlds yet. Switch to Create World to launch one!
                    </div>
                  )}
                </div>
              )}
            </section>
          )}
        </div>

        {/* Right Column: 3D Character Showcase + Multiverse Menus */}
        <div className="lg:col-span-4 flex flex-col gap-5">
          <section
            className={`flex-1 min-h-[340px] rounded-xl p-4 flex flex-col justify-between relative overflow-hidden border ${
              showingSuit && activeChar?.faction === 'villain'
                ? 'bg-gradient-to-b from-[#170716] to-[#0b0815] border-rose-500/50'
                : 'bg-[#0d1424] border-white/10'
            }`}
          >
            <div className="flex items-center justify-between z-10">
              <div className="min-w-0">
                <div
                  className={`text-xs ${
                    showingSuit && activeChar?.faction === 'villain'
                      ? 'text-rose-300 font-bold'
                      : 'text-slate-400'
                  }`}
                >
                  {showingSuit
                    ? activeChar?.faction === 'villain'
                      ? `Evil Villain · Rank ${getEvilRank(profile?.evilReputation || 0).rank}`
                      : 'Active Superhero'
                    : 'Default Voxel Avatar'}
                </div>
                <div className="font-display text-lg font-bold text-white truncate">
                  {showingSuit ? activeChar?.name : profile?.username || 'Human Avatar'}
                </div>
                <div className="text-[11px] text-cyan-400 truncate">
                  {showingSuit
                    ? activeChar?.originalTitle
                    : 'Steve-Style Human · Unlock heroes or villains'}
                </div>
              </div>
              {profile && (
                <div className="text-right font-mono-num text-xs text-amber-400 shrink-0">
                  <div>Lv.{profile.level}</div>
                  <div className="text-slate-400">
                    {profile.xp}/{xpForNextLevel(profile.level)} XP
                  </div>
                </div>
              )}
            </div>

            <div className="flex-1 min-h-[220px]">
              <HeroPreview3D
                suitId={profile?.activeSuit || 'rookie'}
                characterId={unlockedActiveId}
                appearance={avatarAppearance}
                transformForm={showingSuit ? transformForm : 'civilian'}
                suitTier={
                  unlockedActiveId && profile
                    ? getCharacterSuitTier(profile, unlockedActiveId)
                    : 1
                }
              />
            </div>

            <div className="grid grid-cols-3 gap-2 z-10 pt-2">
              <button
                disabled={!profile}
                onClick={() => onOpenModal('characters')}
                className="px-2.5 py-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500 hover:text-slate-950 border border-amber-400/30 text-xs font-semibold text-amber-200 flex items-center justify-center gap-1 disabled:opacity-40 transition-colors"
              >
                <Swords className="w-3.5 h-3.5 shrink-0" />
                Roster ({profile?.unlockedCharacters.length ?? 0}/{CHARACTERS.length})
              </button>
              <button
                disabled={!profile}
                onClick={() => onOpenModal('villain_hq')}
                className="px-2.5 py-2.5 rounded-lg bg-rose-500/20 hover:bg-rose-500 hover:text-white border border-rose-400/40 text-xs font-semibold text-rose-200 flex items-center justify-center gap-1 disabled:opacity-40 transition-colors"
              >
                <Crown className="w-3.5 h-3.5 shrink-0" />
                Villain HQ
              </button>
              <button
                disabled={!profile}
                onClick={() => onOpenModal('gauntlet')}
                className="px-2.5 py-2.5 rounded-lg bg-purple-500/20 hover:bg-purple-500 hover:text-white border border-purple-400/30 text-xs font-semibold text-purple-200 flex items-center justify-center gap-1 disabled:opacity-40 transition-colors"
              >
                <Gem className="w-3.5 h-3.5 shrink-0" />
                Stones ({profile?.collectedStones.length ?? 0}/6)
              </button>
            </div>
          </section>

          <section className="grid grid-cols-2 gap-3">
            <button
              disabled={!profile}
              onClick={() => onOpenModal('powers')}
              className="p-3.5 rounded-xl bg-[#0d1424] border border-white/10 hover:border-amber-400/40 text-left transition-colors disabled:opacity-40"
            >
              <Zap className="w-5 h-5 text-amber-400 mb-1.5" />
              <div className="font-semibold text-sm text-white">Superpowers</div>
              <div className="text-xs text-slate-400">
                {profile?.unlockedPowers.length ?? 0}/{POWER_LIST.length} abilities
              </div>
            </button>
            <button
              disabled={!profile}
              onClick={() => onOpenModal('missions')}
              className="p-3.5 rounded-xl bg-[#0d1424] border border-white/10 hover:border-amber-400/40 text-left transition-colors disabled:opacity-40"
            >
              <Trophy className="w-5 h-5 text-cyan-400 mb-1.5" />
              <div className="font-semibold text-sm text-white">Missions</div>
              <div className="text-xs text-slate-400">
                {profile?.completedMissions.length ?? 0}/7 story quests
              </div>
            </button>
            <button
              disabled={!profile}
              onClick={() => onOpenModal('friends')}
              className="p-3.5 rounded-xl bg-[#0d1424] border border-white/10 hover:border-cyan-400/40 text-left transition-colors disabled:opacity-40"
            >
              <Users className="w-5 h-5 text-emerald-400 mb-1.5" />
              <div className="font-semibold text-sm text-white">Friends</div>
              <div className="text-xs text-slate-400">
                {profile?.friends.length ?? 0} squad members
              </div>
            </button>
            <button
              disabled={!profile}
              onClick={() => onOpenModal('customize')}
              className="p-3.5 rounded-xl bg-[#0d1424] border border-white/10 hover:border-white/25 text-left transition-colors disabled:opacity-40"
            >
              <Shield className="w-5 h-5 text-rose-400 mb-1.5" />
              <div className="font-semibold text-sm text-white">Armor & Craft</div>
              <div className="text-xs text-slate-400">Suits & Blueprints</div>
            </button>
          </section>

          <div className="px-4 py-3 rounded-lg bg-slate-900/60 border border-white/5 text-[11px] text-slate-400 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-sky-400 shrink-0" />
            <span>
              PC: WASD + Mouse + Space + Powers (Q/F/R/C/X/Y/U/I) + Stones (J/K/L/O/N/M, 0 Snap) + Eat (,) + E (Craft) + F3 (Debug)
            </span>
          </div>

          <section
            aria-label="About THE ULTIMATE BLOCKVERSE .io"
            className="p-5 rounded-xl bg-[#0d1424]/90 border border-white/10 space-y-2.5 text-xs text-slate-300 leading-relaxed"
          >
            <h2 className="font-display text-sm font-bold text-white uppercase tracking-wider">
              About THE ULTIMATE BLOCKVERSE .io — Ultimate Blockverse 3D Game
            </h2>
            <p>
              <strong>THE ULTIMATE BLOCKVERSE .io</strong> is a free browser-based Blockverse 3D game
              blending open-world voxel building, survival crafting, vehicles, tamed pets, and
              superhero or villain combat in one seamless sandbox. Start as a customizable voxel
              avatar, explore eight distinct dimensions from Neo-Metro Prime to the Astral Mirror
              Dimension, gather cosmic gems, and unlock over 100 playable heroes, villains, suits,
              and weapons.
            </p>
            <p className="text-slate-400">
              Join public Ultimate Blockverse worlds or host private room codes with friends, trade
              blocks and chat in real time, level up 5-tier superhero suits, command recruited
              companions, or rise through six villain ranks directly on desktop and mobile browsers.
            </p>
          </section>
        </div>
      </main>

      {/* About & Brand Footer */}
      <footer className="w-full border-t border-white/10 bg-[#060913] px-6 py-4 text-xs text-slate-400 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2.5">
          <img
            src="/logo-icon.svg"
            alt="THE ULTIMATE BLOCKVERSE .io icon"
            width={24}
            height={24}
            referrerPolicy="no-referrer"
            className="w-6 h-6 shrink-0"
          />
          <div>
            <span className="font-display font-bold text-slate-200">
              THE ULTIMATE BLOCKVERSE .io
            </span>{' '}
            <span className="text-slate-500">·</span>{' '}
            <span>
              Free 3D browser voxel sandbox with building, crafting, survival, superpowers &amp; multiplayer.
            </span>
          </div>
        </div>
        <div className="flex items-center gap-4 text-[11px] text-slate-500 whitespace-nowrap">
          <span>Desktop &amp; Mobile Ready</span>
          <span>© {new Date().getFullYear()} Ultimate Blockverse</span>
        </div>
      </footer>
    </div>
  );
}
