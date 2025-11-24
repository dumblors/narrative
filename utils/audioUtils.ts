/**
 * Decodes a base64 string into a Uint8Array of bytes.
 */
export function decodeBase64(base64: string): Uint8Array {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

/**
 * Decodes raw PCM audio data into an AudioBuffer.
 * Gemini TTS returns raw PCM data (no headers), so we must decode it manually.
 */
export async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number = 24000,
  numChannels: number = 1
): Promise<AudioBuffer> {
  // Ensure data alignment (must be multiple of 2 for Int16)
  let alignedData = data;
  if (data.byteLength % 2 !== 0) {
    alignedData = data.slice(0, data.byteLength - 1);
  }

  const dataInt16 = new Int16Array(alignedData.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      // Normalize 16-bit integer to float [-1.0, 1.0]
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Renders a new AudioBuffer with pitch and speed effects applied, 
 * and resamples it to a standard 44.1kHz rate for maximum compatibility.
 */
export async function renderProcessedAudio(
  originalBuffer: AudioBuffer,
  speed: number,
  pitch: number,
  targetSampleRate: number = 44100
): Promise<AudioBuffer> {
  // Calculate new duration: originalDuration / speed
  const newDuration = originalBuffer.duration / speed;
  // Calculate total output samples
  const length = Math.ceil(newDuration * targetSampleRate);
  
  // Create an OfflineAudioContext (Virtual Studio)
  const offlineCtx = new OfflineAudioContext(
    originalBuffer.numberOfChannels,
    length,
    targetSampleRate
  );

  // Create a source node with the original buffer
  const source = offlineCtx.createBufferSource();
  source.buffer = originalBuffer;
  
  // Apply Effects
  source.playbackRate.value = speed;
  // Apply pitch shifting using detune (1200 cents = 1 octave)
  source.detune.value = 1200 * Math.log2(pitch);
  
  source.connect(offlineCtx.destination);
  source.start(0);

  // Render the audio
  return await offlineCtx.startRendering();
}

/**
 * Writes a string to a DataView.
 */
function writeString(view: DataView, offset: number, string: string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

/**
 * Converts an AudioBuffer to a WAV Blob.
 */
export function audioBufferToWav(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const format = 1; // PCM (uncompressed)
  const bitDepth = 16;
  
  const bytesPerSample = bitDepth / 8; // Should be 2
  const blockAlign = numChannels * bytesPerSample;
  
  const bufferLength = buffer.length;
  const dataByteLength = bufferLength * numChannels * bytesPerSample;
  const headerByteLength = 44;
  const totalLength = headerByteLength + dataByteLength;

  const arrayBuffer = new ArrayBuffer(totalLength);
  const view = new DataView(arrayBuffer);

  // *** RIFF CHUNK ***
  // RIFF identifier
  writeString(view, 0, 'RIFF');
  // file length (totalLength - 8)
  view.setUint32(4, 36 + dataByteLength, true);
  // RIFF type
  writeString(view, 8, 'WAVE');
  
  // *** FMT CHUNK (Format) ***
  // format chunk identifier
  writeString(view, 12, 'fmt ');
  // format chunk length (16 for PCM)
  view.setUint32(16, 16, true);
  // sample format (1 = PCM)
  view.setUint16(20, format, true);
  // channel count
  view.setUint16(22, numChannels, true);
  // sample rate
  view.setUint32(24, sampleRate, true);
  // byte rate (sample rate * block align)
  view.setUint32(28, sampleRate * blockAlign, true);
  // block align (channel count * bytes per sample)
  view.setUint16(32, blockAlign, true);
  // bits per sample
  view.setUint16(34, bitDepth, true);
  
  // *** DATA CHUNK ***
  // data chunk identifier
  writeString(view, 36, 'data');
  // data chunk length
  view.setUint32(40, dataByteLength, true);

  // Write interleaved data (CORRIGIDO)
  const offset = 44; // Start of data chunk
  
  for (let i = 0; i < bufferLength; i++) {
    for (let channel = 0; channel < numChannels; channel++) {
      const sample = buffer.getChannelData(channel)[i];
      
      // 1. Clamp value between -1 and 1
      const clamped = Math.max(-1, Math.min(1, sample));
      
      // 2. Scale to 16-bit integer range [-32768, 32767] and round
      // Usa 32767.0 para garantir o máximo positivo sem overflow
      const int16 = Math.round(clamped * 32767.0); 
      
      // 3. Write 16-bit integer (little-endian: true)
      const byteOffset = offset + (i * blockAlign) + (channel * bytesPerSample);
      view.setInt16(byteOffset, int16, true);
    }
  }

  return new Blob([view], { type: 'audio/wav' });
}