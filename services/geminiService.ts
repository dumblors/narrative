import { GoogleGenAI, Modality } from "@google/genai";
import { VoiceName } from "../types";

const API_KEY = process.env.API_KEY || '';

// Initialize the client
const ai = new GoogleGenAI({ apiKey: API_KEY });

/**
 * Generates speech from text using the Gemini 2.5 Flash TTS model.
 * Returns the base64 encoded raw PCM audio data.
 */
export const generateSpeech = async (text: string, voice: VoiceName, accent: string): Promise<string> => {
  if (!API_KEY) {
    throw new Error("API Key is missing. Please check your environment configuration.");
  }

  try {
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash-preview-tts",
      contents: [{ parts: [{ text: text }] }],
      config: {
        systemInstruction: accent !== 'Padrão' 
          ? `You are a professional voice actor. Read the following text with a clear ${accent} accent.` 
          : undefined,
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: voice },
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      throw new Error("No audio data returned from Gemini API.");
    }

    return base64Audio;
  } catch (error) {
    console.error("Gemini TTS Error:", error);
    throw error;
  }
};

/**
 * Uses Gemini LLM to rewrite text to match a specific narration style/instruction.
 */
export const refineText = async (text: string, instruction: string, intensity: number): Promise<string> => {
  if (!API_KEY) throw new Error("API Key missing");
  if (!instruction.trim()) return text;

  try {
    // We use the standard flash model for text manipulation
    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: `Você é um diretor de dublagem especialista em roteiros para Text-to-Speech (TTS).
      
      Sua tarefa: Reescreva o texto abaixo para que, quando lido por uma IA, ele soe exatamente conforme a instrução de sentimento/estilo fornecida.
      
      Instrução de Estilo: "${instruction}"
      Nível de Intensidade do Estilo: ${intensity}% (0% = sutil, 100% = exagerado/extremo)
      
      Técnicas obrigatórias para usar na reescrita baseadas na intensidade:
      1. Use pontuação estratégica (reticências '...' para pausas longas, vírgulas para ritmo).
      2. Se a intensidade for alta (>70%), use MUITA pontuação expressiva e CAIXA ALTA para ênfase.
      3. Se a intensidade for baixa (<30%), faça poucas alterações, mantendo o texto mais natural.
      4. Mantenha o idioma original do texto.
      5. NÃO adicione explicações antes ou depois, retorne APENAS o texto reescrito pronto para ser narrado.
      
      Texto original: "${text}"`,
    });

    return response.text?.trim() || text;
  } catch (error) {
    console.error("Text refinement error:", error);
    return text; // Fallback to original text
  }
};