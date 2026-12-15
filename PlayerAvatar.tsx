import { useState } from 'react';
import {
  Crown,
  Flame,
  Gem,
  Orbit,
  Shield,
  Skull,
  Snowflake,
  Sparkles,
  Star,
  Swords,
  Zap,
} from 'lucide-react';

export const AVATAR_PRESETS = [
  { id: 'portal', label: 'Portal' },
  { id: 'iron', label: 'Tech Core' },
  { id: 'spider', label: 'Striker' },
  { id: 'shield', label: 'Aegis' },
  { id: 'bolt', label: 'Volt' },
  { id: 'flame', label: 'Solar' },
  { id: 'frost', label: 'Cryo' },
  { id: 'cosmic', label: 'Astral' },
  { id: 'crown', label: 'Royal' },
  { id: 'skull', label: 'Phantom' },
  { id: 'star', label: 'Nova' },
  { id: 'gem', label: 'Infinity' },
] as const;

export const AVATAR_COLORS = [
  '#38bdf8',
  '#818cf8',
  '#a855f7',
  '#f43f5e',
  '#f59e0b',
  '#10b981',
  '#06b6d4',
  '#ec4899',
];

function isSafeHttpsUrl(raw?: string): boolean {
  if (!raw) return false;
  try {
    return new URL(raw).protocol === 'https:';
  } catch {
    return false;
  }
}

interface PlayerAvatarProps {
  username: string;
  avatarId?: string;
  avatarColor?: string;
  avatarUrl?: string;
  size?: 'sm' | 'md' | 'lg';
}

export function PlayerAvatar({
  username,
  avatarId = 'portal',
  avatarColor = '#38bdf8',
  avatarUrl,
  size = 'md',
}: PlayerAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === 'sm' ? 'w-7 h-7 rounded-md' : size === 'lg' ? 'w-14 h-14 rounded-xl' : 'w-9 h-9 rounded-lg';
  const iconCls = size === 'sm' ? 'w-3.5 h-3.5' : size === 'lg' ? 'w-7 h-7' : 'w-4 h-4';

  if (avatarUrl && isSafeHttpsUrl(avatarUrl) && !imgFailed) {
    return (
      <img
        src={avatarUrl}
        alt={`${username} avatar`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${dims} object-cover border border-white/25 shrink-0`}
      />
    );
  }

  const renderIcon = () => {
    switch (avatarId) {
      case 'iron':
        return <Sparkles className={iconCls} />;
      case 'spider':
        return <Swords className={iconCls} />;
      case 'shield':
        return <Shield className={iconCls} />;
      case 'bolt':
        return <Zap className={iconCls} />;
      case 'flame':
        return <Flame className={iconCls} />;
      case 'frost':
        return <Snowflake className={iconCls} />;
      case 'cosmic':
        return <Orbit className={iconCls} />;
      case 'crown':
        return <Crown className={iconCls} />;
      case 'skull':
        return <Skull className={iconCls} />;
      case 'star':
        return <Star className={iconCls} />;
      case 'gem':
        return <Gem className={iconCls} />;
      default:
        return (
          <span className="font-display font-bold uppercase text-xs">
            {(username || 'B').slice(0, 2)}
          </span>
        );
    }
  };

  return (
    <div
      className={`${dims} flex items-center justify-center text-white border border-white/25 shadow shrink-0`}
      style={{
        background: `linear-gradient(135deg, ${avatarColor} 0%, #1e1b4b 100%)`,
      }}
      title={username}
    >
      {renderIcon()}
    </div>
  );
}
