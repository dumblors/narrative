export enum VoiceName {
  Kore = 'Kore',
  Puck = 'Puck',
  Charon = 'Charon',
  Fenrir = 'Fenrir',
  Zephyr = 'Zephyr',
}

export type Accent = 'Padrão' | 'Britânico' | 'Americano' | 'Australiano' | 'Indiano';

export enum NarrationStyle {
  Natural = 'Natural',
  Excited = 'Empolgante',
  Calm = 'Calma',
  Professional = 'Profissional',
  Dramatic = 'Dramática',
}

export interface AudioState {
  isPlaying: boolean;
  isLoading: boolean;
  isRefining: boolean; // New state for text optimization
  error: string | null;
  duration: number;
  currentTime: number;
}

export interface HistoryItem {
  id: string;
  text: string;
  voice: VoiceName;
  timestamp: number;
  audioData: ArrayBuffer; // Stored raw PCM data
}