import React from 'react';
import { VoiceName } from '../types';

interface VoiceSelectorProps {
  selectedVoice: VoiceName;
  onChange: (voice: VoiceName) => void;
  disabled: boolean;
}

const voices = [
  // Female Voices
  { name: VoiceName.Kore, gender: 'Female', style: 'Calm / Soothing', color: 'from-pink-500/20 to-purple-500/20', border: 'group-hover:border-pink-500/50' },
  { name: VoiceName.Zephyr, gender: 'Female', style: 'Soft / Gentle', color: 'from-pink-500/20 to-purple-500/20', border: 'group-hover:border-pink-500/50' },
  // Male Voices
  { name: VoiceName.Puck, gender: 'Male', style: 'Energetic', color: 'from-blue-500/20 to-cyan-500/20', border: 'group-hover:border-blue-500/50' },
  { name: VoiceName.Charon, gender: 'Male', style: 'Deep / Steady', color: 'from-blue-500/20 to-cyan-500/20', border: 'group-hover:border-blue-500/50' },
  { name: VoiceName.Fenrir, gender: 'Male', style: 'Authoritative', color: 'from-blue-500/20 to-cyan-500/20', border: 'group-hover:border-blue-500/50' },
];

const VoiceSelector: React.FC<VoiceSelectorProps> = ({ selectedVoice, onChange, disabled }) => {
  return (
    <div className="w-full space-y-3">
      <label className="block text-sm font-medium text-slate-400">Select Voice</label>
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {voices.map((v) => (
          <button
            key={v.name}
            onClick={() => onChange(v.name)}
            disabled={disabled}
            className={`
              group relative flex flex-col items-start justify-between p-3 h-24 rounded-xl border transition-all duration-200 text-left
              ${selectedVoice === v.name
                ? 'bg-slate-800 border-indigo-500 ring-1 ring-indigo-500/50'
                : 'bg-slate-900/50 border-slate-800 hover:bg-slate-800'
              }
              ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}
            `}
          >
            <div className={`absolute inset-0 bg-gradient-to-br ${v.color} opacity-0 ${selectedVoice === v.name ? 'opacity-100' : 'group-hover:opacity-30'} transition-opacity rounded-xl`} />
            
            <div className="relative z-10 w-full">
              <div className="flex justify-between items-start w-full">
                <span className={`font-bold text-sm ${selectedVoice === v.name ? 'text-white' : 'text-slate-300'}`}>
                  {v.name}
                </span>
                {v.gender === 'Female' ? (
                  <span className="text-[10px] bg-pink-500/20 text-pink-300 px-1.5 py-0.5 rounded uppercase tracking-wider">Fem</span>
                ) : (
                  <span className="text-[10px] bg-blue-500/20 text-blue-300 px-1.5 py-0.5 rounded uppercase tracking-wider">Male</span>
                )}
              </div>
              <div className="mt-3 text-[11px] text-slate-400 font-medium leading-tight">
                {v.style}
              </div>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
};

export default VoiceSelector;