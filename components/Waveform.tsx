import React from 'react';

interface WaveformProps {
  isPlaying: boolean;
}

const Waveform: React.FC<WaveformProps> = ({ isPlaying }) => {
  return (
    <div className="flex items-end justify-center space-x-1 h-16 overflow-hidden">
      {[...Array(12)].map((_, i) => (
        <div
          key={i}
          className={`w-1.5 bg-gradient-to-t from-indigo-500 to-cyan-400 rounded-t-md ${isPlaying ? 'animate-bar' : 'h-2 opacity-50'}`}
          style={{
            animationDuration: `${400 + Math.random() * 300}ms`,
            animationDelay: `-${Math.random() * 500}ms`,
          }}
        ></div>
      ))}
    </div>
  );
};

export default Waveform;