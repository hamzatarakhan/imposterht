import type { MafiaState, Ranking } from '@/lib/mafia';

/** plays: one of the players narrates and gets a card too. stands: the narrator has no card and sees every role. */
export type NarratorMode = 'plays' | 'stands';

export interface Lobbyist { id: string; name: string; avatar: string; away?: boolean }
/** What the creator's phone shares with everyone in the room. */
export interface Snapshot { lobby: Lobbyist[]; game: MafiaState | null; seen: string[]; votes: Record<string, number>; mafiaPicks: Record<string, number>; cardsOnly?: boolean; ranking?: Ranking; kicked?: string[];
  mode?: NarratorMode;
  /** id of the person who narrates (see NarratorMode for what they get) */
  narrator?: string;
  /** shown read-only on every phone in the lobby: the room creator and the ranking's group */
  host?: Lobbyist; group?: string;
  /** the group's alert key (see roomPushService) */
  groupKey?: string }

export const NARRATOR_NAME: Record<NarratorMode, string> = { plays: '🎭 راوي لاعب', stands: '🎙️ قائد اللعبة' };
export const narratorMode = (s: Pick<Snapshot, 'mode'>): NarratorMode => s.mode ?? 'plays';
