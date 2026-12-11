import { PlayerColor, TeamId } from './types';

export interface PlayerVisualTheme {
  name: string;
  team: TeamId;
  teamLabel: string;
  symbol: string;
  hex: string;
  darkHex: string;
  tintHex: string;
  softBg: string;
  borderHex: string;
  textHex: string;
  badgeBg: string;
}

export const PLAYER_THEME: Record<PlayerColor, PlayerVisualTheme> = {
  red: {
    name: 'Red',
    team: 'team1',
    teamLabel: 'Team 1',
    symbol: '◆',
    hex: '#DC2626',
    darkHex: '#991B1B',
    tintHex: '#FEE2E2',
    softBg: 'bg-red-500/12',
    borderHex: '#F87171',
    textHex: 'text-red-400',
    badgeBg: 'bg-red-600',
  },
  yellow: {
    name: 'Yellow',
    team: 'team1',
    teamLabel: 'Team 1',
    symbol: '▲',
    hex: '#D97706',
    darkHex: '#92400E',
    tintHex: '#FEF3C7',
    softBg: 'bg-amber-500/12',
    borderHex: '#FBBF24',
    textHex: 'text-amber-400',
    badgeBg: 'bg-amber-500',
  },
  blue: {
    name: 'Blue',
    team: 'team2',
    teamLabel: 'Team 2',
    symbol: '●',
    hex: '#2563EB',
    darkHex: '#1E40AF',
    tintHex: '#DBEAFE',
    softBg: 'bg-blue-500/12',
    borderHex: '#60A5FA',
    textHex: 'text-blue-400',
    badgeBg: 'bg-blue-600',
  },
  green: {
    name: 'Green',
    team: 'team2',
    teamLabel: 'Team 2',
    symbol: '■',
    hex: '#16A34A',
    darkHex: '#166534',
    tintHex: '#DCFCE7',
    softBg: 'bg-emerald-500/12',
    borderHex: '#4ADE80',
    textHex: 'text-emerald-400',
    badgeBg: 'bg-emerald-600',
  },
};

export const TEAM_THEME: Record<
  TeamId,
  { name: string; subtitle: string; accentHex: string; borderClass: string }
> = {
  team1: {
    name: 'Team 1',
    subtitle: 'Red & Yellow',
    accentHex: '#F59E0B',
    borderClass: 'border-amber-500/35',
  },
  team2: {
    name: 'Team 2',
    subtitle: 'Blue & Green',
    accentHex: '#38BDF8',
    borderClass: 'border-sky-500/35',
  },
};
