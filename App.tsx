import React, { useState, useRef, useEffect, useCallback } from 'react';
import { VoiceName, AudioState, HistoryItem, Accent } from './types';
import { decodeBase64, decodeAudioData, audioBufferToWav, renderProcessedAudio } from './utils/audioUtils';
import { generateSpeech, refineText } from './services/geminiService';
import VoiceSelector from './components/VoiceSelector';
import Waveform from './components/Waveform';
import { SparklesIcon, PlayIcon, StopIcon, DownloadIcon } from './components/Icons';

// Simple Restore/Edit Icon
const EditIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10" />
  </svg>
);

// Globe Icon for Accent
const GlobeIcon = ({ className }: { className?: string }) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M12 21a9.004 9.004 0 008.716-6.747M12 21a9.004 9.004 0 01-8.716-6.747M12 21c2.485 0 4.5-4.03 4.5-9S14.485 3 12 3m0 18c-2.485 0-4.5-4.03-4.5-9S9.515 3 12 3m0 0a8.997 8.997 0 017.843 4.582M12 3a8.997 8.997 0 00-7.843 4.582m15.686 0A11.953 11.953 0 0112 10.5c-2.998 0-5.74-1.1-7.843-2.918m15.686 0A8.959 8.959 0 0121 12c0 .778-.099 1.533-.284 2.253m0 0A17.919 17.919 0 0112 16.5c-3.162 0-6.133-.815-8.716-2.247m0 0A9.015 9.015 0 013 12c0-1.605.42-3.113 1.157-4.418" />
  </svg>
);

export default function App() {
  const [text, setText] = useState('');
  const [voice, setVoice] = useState<VoiceName>(VoiceName.Kore);
  const [accent, setAccent] = useState<Accent>('Padrão');
  const [playbackSpeed, setPlaybackSpeed] = useState(1.0);
  const [pitch, setPitch] = useState(1.0);
  
  // Director Mode State
  const [directorPrompt, setDirectorPrompt] = useState('');
  const [intensity, setIntensity] = useState(50);
  const quickStyles = ['Dramático', 'Sussurrando', 'Noticiário Urgente', 'Muito Feliz', 'Melancólico', 'Sarcástico'];
  const accents: Accent[] = ['Padrão', 'Britânico', 'Americano', 'Australiano', 'Indiano'];

  const [audioState, setAudioState] = useState<AudioState>({
    isPlaying: false,
    isLoading: false,
    isRefining: false,
    error: null,
    duration: 0,
    currentTime: 0,
  });
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [canDownload, setCanDownload] = useState(false);

  // Audio Context Refs
  const audioContextRef = useRef<AudioContext | null>(null);
  const audioSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const audioBufferRef = useRef<AudioBuffer | null>(null);
  const startTimeRef = useRef<number>(0);

  const getAudioContext = () => {
    if (!audioContextRef.current) {
      audioContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({
        sampleRate: 24000
      });
    }
    if (audioContextRef.current.state === 'suspended') {
      audioContextRef.current.resume();
    }
    return audioContextRef.current;
  };

  const stopAudio = useCallback(() => {
    if (audioSourceRef.current) {
      try {
        audioSourceRef.current.stop();
      } catch (e) { }
      audioSourceRef.current.disconnect();
      audioSourceRef.current = null;
    }
    setAudioState(prev => ({ ...prev, isPlaying: false }));
  }, []);

  const playAudio = useCallback(async (buffer: AudioBuffer) => {
    const ctx = getAudioContext();
    stopAudio();

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = playbackSpeed;
    
    // Apply pitch using detune. 
    // 1200 cents = 1 octave. 
    // formula: 1200 * log2(pitch_multiplier)
    const detuneValue = 1200 * Math.log2(pitch);
    source.detune.value = detuneValue;

    source.connect(ctx.destination);
    
    source.onended = () => {
      setAudioState(prev => ({ ...prev, isPlaying: false }));
    };

    source.start(0);
    startTimeRef.current = ctx.currentTime;
    audioSourceRef.current = source;
    audioBufferRef.current = buffer;
    setCanDownload(true);

    setAudioState(prev => ({
      ...prev,
      isPlaying: true,
      duration: buffer.duration / playbackSpeed
    }));
  }, [stopAudio, playbackSpeed, pitch]);

  // Re-apply speed and pitch if sliders change while playing
  useEffect(() => {
    if (audioSourceRef.current && audioState.isPlaying) {
      audioSourceRef.current.playbackRate.value = playbackSpeed;
      
      const detuneValue = 1200 * Math.log2(pitch);
      audioSourceRef.current.detune.value = detuneValue;
    }
  }, [playbackSpeed, pitch, audioState.isPlaying]);

  const handleRefineText = async () => {
    if (!text.trim() || !directorPrompt.trim()) return;
    setAudioState(prev => ({ ...prev, isRefining: true }));
    try {
      const refined = await refineText(text, directorPrompt, intensity);
      setText(refined);
    } catch (e) {
      console.error(e);
    } finally {
      setAudioState(prev => ({ ...prev, isRefining: false }));
    }
  };

  const handleNarrate = async () => {
    if (!text.trim()) return;

    stopAudio();
    setAudioState(prev => ({ ...prev, isLoading: true, error: null }));
    setCanDownload(false);

    try {
      // Pass the selected accent to the service
      const base64Audio = await generateSpeech(text, voice, accent);
      const audioBytes = decodeBase64(base64Audio);
      const ctx = getAudioContext();
      const audioBuffer = await decodeAudioData(audioBytes, ctx);

      // Save raw bytes to history
      setHistory(prev => [
        { 
          id: Date.now().toString(), 
          text: text, 
          voice, 
          timestamp: Date.now(),
          audioData: audioBytes.buffer.slice(0) // Clone buffer
        },
        ...prev.slice(0, 9)
      ]);

      await playAudio(audioBuffer);
      setAudioState(prev => ({ ...prev, isLoading: false }));
    } catch (err: any) {
      setAudioState(prev => ({
        ...prev,
        isLoading: false,
        error: err.message || "Failed to generate speech. Please try again."
      }));
    }
  };

  const downloadWav = (buffer: AudioBuffer, fileName: string) => {
    const wavBlob = audioBufferToWav(buffer);
    const url = URL.createObjectURL(wavBlob);
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);
    }, 100);
  };

  const handleDownload = async () => {
    if (!audioBufferRef.current) return;
    setAudioState(prev => ({ ...prev, isLoading: true }));
    try {
      // Render the audio with current effects applied (Pitch/Speed)
      const processedBuffer = await renderProcessedAudio(
        audioBufferRef.current, 
        playbackSpeed, 
        pitch
      );
      
      const safeText = text.substring(0, 20).replace(/[^a-z0-9]/gi, '_').toLowerCase();
      downloadWav(processedBuffer, `gemini_${voice}_${safeText}.wav`);
    } catch (err) {
      console.error("Download processing failed", err);
    } finally {
      setAudioState(prev => ({ ...prev, isLoading: false }));
    }
  };

  // --- History Functions ---

  const handleHistoryPlay = async (item: HistoryItem) => {
    try {
      stopAudio(); // Stop any current playback
      setAudioState(prev => ({ ...prev, isLoading: true })); // Show loading state briefly
      
      const ctx = getAudioContext();
      // Decode the stored AudioBuffer
      // Note: audioData is ArrayBuffer, we need Uint8Array for decodeAudioData utility
      const audioBuffer = await decodeAudioData(new Uint8Array(item.audioData), ctx);
      
      await playAudio(audioBuffer);
      setAudioState(prev => ({ ...prev, isLoading: false }));
    } catch (err) {
      console.error("Error playing history item:", err);
      setAudioState(prev => ({ ...prev, isLoading: false }));
    }
  };

  const handleHistoryDownload = async (item: HistoryItem) => {
    try {
      setAudioState(prev => ({ ...prev, isLoading: true }));
      const ctx = getAudioContext();
      const audioBuffer = await decodeAudioData(new Uint8Array(item.audioData), ctx);
      
      // Apply CURRENT sliders to the history item for the download
      // This allows users to "remaster" old clips with new speed/pitch settings
      const processedBuffer = await renderProcessedAudio(
        audioBuffer, 
        playbackSpeed, 
        pitch
      );

      const safeText = item.text.substring(0, 20).replace(/[^a-z0-9]/gi, '_').toLowerCase();
      downloadWav(processedBuffer, `gemini_${item.voice}_${safeText}.wav`);
    } catch (err) {
      console.error("Error downloading history item:", err);
    } finally {
      setAudioState(prev => ({ ...prev, isLoading: false }));
    }
  };

  const handleRestoreText = (item: HistoryItem) => {
    setText(item.text);
    setVoice(item.voice);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  useEffect(() => {
    return () => {
      stopAudio();
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
    };
  }, [stopAudio]);

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-start p-4 sm:p-8">
      <div className="w-full max-w-3xl bg-slate-900 rounded-3xl shadow-2xl shadow-black/50 overflow-hidden border border-slate-800">
        
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 p-6 sm:p-8">
          <div className="flex items-center space-x-3">
            <div className="p-2 bg-white/20 rounded-xl backdrop-blur-md">
              <SparklesIcon className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold text-white tracking-tight">Gemini Narrator</h1>
          </div>
          <p className="text-indigo-100 mt-2 opacity-90 max-w-lg">
            Texto-para-Fala avançado. Escolha uma voz e use o "Modo Diretor" para definir o sentimento exato da narração.
          </p>
        </div>

        <div className="p-6 sm:p-8 space-y-8">
          
          {/* Voice & Accent Selection */}
          <div className="space-y-4">
             <div className="flex justify-between items-end">
                <VoiceSelector 
                  selectedVoice={voice} 
                  onChange={setVoice} 
                  disabled={audioState.isLoading}
                />
             </div>
             
             {/* Accent Selector */}
             <div className="bg-slate-800/50 p-3 rounded-xl border border-slate-800 flex items-center gap-4">
                <div className="flex items-center gap-2 text-indigo-400">
                   <GlobeIcon className="w-5 h-5" />
                   <span className="text-sm font-medium">Sotaque da Voz</span>
                </div>
                <div className="flex-1 flex gap-2 overflow-x-auto pb-1 sm:pb-0 scrollbar-none">
                   {accents.map((acc) => (
                      <button
                        key={acc}
                        onClick={() => setAccent(acc)}
                        disabled={audioState.isLoading}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all whitespace-nowrap
                           ${accent === acc 
                             ? 'bg-indigo-500 text-white shadow-lg shadow-indigo-500/20' 
                             : 'bg-slate-700 text-slate-400 hover:bg-slate-600'
                           }
                        `}
                      >
                         {acc}
                      </button>
                   ))}
                </div>
             </div>
          </div>

          {/* Director Mode / Sentiment Input */}
          <div className="space-y-4">
            <div className="flex flex-col gap-2">
               <div className="flex items-center justify-between">
                 <label className="text-sm font-medium text-indigo-400 flex items-center gap-2">
                   <SparklesIcon className="w-4 h-4" />
                   Modo Diretor (Sentimento da IA)
                 </label>
                 <span className="text-xs text-indigo-300 font-medium bg-indigo-500/10 px-2 py-0.5 rounded border border-indigo-500/20">
                   Intensidade: {intensity}%
                 </span>
               </div>
               
               {/* Intensity Slider */}
               <div className="w-full px-1 mb-2">
                  <input 
                    type="range" 
                    min="0" 
                    max="100" 
                    value={intensity}
                    onChange={(e) => setIntensity(parseInt(e.target.value))}
                    className="w-full h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500 hover:accent-indigo-400 transition-all"
                  />
                  <div className="flex justify-between text-[10px] text-slate-500 mt-1 uppercase tracking-wider font-semibold">
                    <span>Sutil</span>
                    <span>Exagerado</span>
                  </div>
               </div>
               
               <div className="flex flex-col sm:flex-row gap-2">
                 <input 
                    type="text"
                    value={directorPrompt}
                    onChange={(e) => setDirectorPrompt(e.target.value)}
                    placeholder="Ex: Leia como um sussurro assustador..."
                    className="flex-1 bg-slate-950 border border-slate-700 rounded-lg px-4 py-2 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-indigo-500 transition-colors"
                    disabled={audioState.isRefining}
                 />
                 <button 
                    onClick={handleRefineText}
                    disabled={!directorPrompt.trim() || !text.trim() || audioState.isRefining}
                    className={`px-4 py-2 rounded-lg font-medium text-sm transition-all flex items-center justify-center gap-2 whitespace-nowrap
                      ${!directorPrompt.trim() || !text.trim() 
                        ? 'bg-slate-800 text-slate-500 cursor-not-allowed' 
                        : 'bg-indigo-600 text-white hover:bg-indigo-500 shadow-lg shadow-indigo-500/20'
                      }
                    `}
                 >
                   {audioState.isRefining ? (
                     <span className="animate-pulse">Aplicando...</span>
                   ) : (
                     <>
                       <SparklesIcon className="w-4 h-4" />
                       Aplicar Estilo
                     </>
                   )}
                 </button>
               </div>

               {/* Quick Tags */}
               <div className="flex flex-wrap gap-2 mt-1">
                 {quickStyles.map(style => (
                   <button
                     key={style}
                     onClick={() => setDirectorPrompt(style)}
                     className={`text-[11px] px-2 py-1 rounded border transition-colors ${directorPrompt === style ? 'bg-indigo-900/50 border-indigo-500 text-indigo-300' : 'bg-slate-800/50 border-slate-700 text-slate-400 hover:border-slate-600'}`}
                   >
                     {style}
                   </button>
                 ))}
               </div>
            </div>

            {/* Text Area */}
            <div className="relative group pt-2">
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Digite o texto aqui..."
                className="w-full h-40 bg-slate-950 text-slate-200 p-4 rounded-xl border border-slate-700 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition-all resize-none text-lg placeholder:text-slate-600 leading-relaxed"
                disabled={audioState.isLoading}
              />
              <div className="absolute bottom-4 right-4 text-xs text-slate-500 font-medium bg-slate-900/80 px-2 py-1 rounded">
                {text.length} caracteres
              </div>
            </div>
          </div>

          {/* Control Bar */}
          <div className="flex flex-col gap-6 p-6 bg-slate-800/40 rounded-2xl border border-slate-800">
            
            {/* Playback Controls Row */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-6">
              
              {/* Sliders Container */}
              <div className="w-full sm:w-1/2 grid grid-cols-2 gap-4">
                 {/* Speed Slider */}
                 <div className="flex flex-col gap-2">
                    <div className="flex justify-between text-xs font-medium text-slate-400">
                       <span>Velocidade</span>
                       <span>{playbackSpeed}x</span>
                    </div>
                    <input 
                       type="range" 
                       min="0.75" 
                       max="1.5" 
                       step="0.25"
                       value={playbackSpeed}
                       onChange={(e) => setPlaybackSpeed(parseFloat(e.target.value))}
                       className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-indigo-500"
                    />
                 </div>

                 {/* Pitch Slider */}
                 <div className="flex flex-col gap-2">
                    <div className="flex justify-between text-xs font-medium text-slate-400">
                       <span>Tom (Pitch)</span>
                       <span>{pitch.toFixed(1)}</span>
                    </div>
                    <input 
                       type="range" 
                       min="0.5" 
                       max="2.0" 
                       step="0.1"
                       value={pitch}
                       onChange={(e) => setPitch(parseFloat(e.target.value))}
                       className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-pink-500"
                    />
                 </div>
              </div>

              {/* Waveform */}
              <div className="flex-1 w-full flex items-center justify-center h-12 px-4">
                 {audioState.isPlaying || audioState.isLoading ? (
                    <Waveform isPlaying={audioState.isPlaying && !audioState.isLoading} />
                 ) : (
                    <div className="text-slate-600 text-xs uppercase tracking-widest font-semibold text-center">Pronto para narrar</div>
                 )}
              </div>

              {/* Action Buttons */}
              <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                 <button
                  onClick={handleDownload}
                  disabled={!canDownload || audioState.isLoading}
                  className={`p-3 rounded-xl border transition-all ${!canDownload ? 'bg-slate-800 text-slate-600 border-slate-700' : 'bg-slate-700 text-white border-slate-600 hover:bg-slate-600'}`}
                  title="Download Audio (WAV)"
                 >
                   <DownloadIcon className="w-5 h-5" />
                 </button>

                {audioState.isPlaying ? (
                   <button onClick={stopAudio} className="flex items-center space-x-2 bg-red-500/10 text-red-400 hover:bg-red-500/20 border border-red-500/50 px-6 py-3 rounded-xl font-semibold transition-all">
                     <StopIcon className="w-5 h-5" />
                     <span>Parar</span>
                   </button>
                ) : (
                  <button
                    onClick={handleNarrate}
                    disabled={!text.trim() || audioState.isLoading}
                    className={`flex items-center space-x-2 px-8 py-3 rounded-xl font-semibold text-white shadow-lg transition-all
                      ${!text.trim() || audioState.isLoading 
                        ? 'bg-slate-700 cursor-not-allowed opacity-50' 
                        : 'bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-400 hover:to-purple-500 hover:shadow-indigo-500/25 active:scale-95'
                      }
                    `}
                  >
                    {audioState.isLoading ? (
                      <span className="animate-spin w-5 h-5 border-2 border-white/30 border-t-white rounded-full" />
                    ) : (
                      <>
                        <PlayIcon className="w-5 h-5" />
                        <span>Narrar</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Error Display */}
          {audioState.error && (
            <div className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm text-center">
              {audioState.error}
            </div>
          )}

          {/* History */}
          {history.length > 0 && (
            <div className="pt-8 border-t border-slate-800">
              <h3 className="text-xs font-bold text-slate-500 mb-4 uppercase tracking-wider">Histórico Recente</h3>
              <div className="space-y-3">
                {history.map((item) => (
                  <div 
                    key={item.id} 
                    className="flex flex-col sm:flex-row items-center gap-3 p-3 bg-slate-800/30 border border-slate-800/50 rounded-lg hover:bg-slate-800 hover:border-slate-700 transition-all group min-w-0"
                  >
                    {/* Text Preview */}
                    <div className="flex-1 w-full sm:w-auto text-left min-w-0">
                      <p className="text-slate-300 text-sm truncate mb-1 pr-2" title={item.text}>
                        {item.text.length > 60 ? item.text.substring(0, 60) + '...' : item.text}
                      </p>
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] text-slate-500 bg-slate-900 px-1.5 py-0.5 rounded">{item.voice}</span>
                        <span className="text-[10px] text-slate-600">{new Date(item.timestamp).toLocaleTimeString()}</span>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end border-t sm:border-t-0 border-slate-800 pt-2 sm:pt-0 mt-2 sm:mt-0 flex-shrink-0">
                      <button 
                        onClick={() => handleHistoryPlay(item)}
                        className="p-2 rounded-lg bg-indigo-500/10 text-indigo-400 hover:bg-indigo-500/20 hover:text-white transition-colors"
                        title="Play recording"
                      >
                         <PlayIcon className="w-4 h-4" />
                      </button>

                      <button 
                        onClick={() => handleHistoryDownload(item)}
                        className="p-2 rounded-lg bg-slate-700/50 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
                        title="Download Audio (WAV)"
                      >
                         <DownloadIcon className="w-4 h-4" />
                      </button>

                      <div className="w-px h-4 bg-slate-700 mx-1"></div>

                      <button 
                        onClick={() => handleRestoreText(item)}
                        className="p-2 rounded-lg bg-slate-700/50 text-slate-400 hover:bg-slate-700 hover:text-white transition-colors"
                        title="Restore text to editor"
                      >
                         <EditIcon className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}