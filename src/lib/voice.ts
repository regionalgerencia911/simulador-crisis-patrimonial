import type { VoiceProfile } from '../engine/types';
import { authHeaders } from './config';

/**
 * Capa de voz.
 *  - Reconocimiento (STT): Web Speech API del navegador (Chrome, Edge, Safari). Sin credenciales.
 *    Nota de privacidad: algunos navegadores procesan el audio en servidores del fabricante.
 *  - Síntesis (TTS): proveedor del servidor (/api/tts, ElevenLabs) si está configurado;
 *    si no, speechSynthesis del navegador.
 *  - Interrupción: al activar el micrófono se detiene la voz del personaje (barge-in).
 */

type SR = any;
const getSR = (): SR | null => (typeof window === 'undefined' ? null : (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition ?? null);

export const sttSupported = () => !!getSR();
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export interface ListenHandlers {
  onPartial?: (text: string) => void;
  onFinal: (text: string) => void;
  onError?: (msg: string) => void;
  onEnd?: () => void;
}

export function startListening(h: ListenHandlers): () => void {
  const SRC = getSR();
  if (!SRC) {
    h.onError?.('Este navegador no soporta reconocimiento de voz. Use Chrome o Edge, o responda por texto.');
    return () => {};
  }
  stopSpeaking();
  const rec = new SRC();
  rec.lang = 'es-MX';
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  rec.onresult = (ev: any) => {
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const t = ev.results[i][0].transcript;
      if (ev.results[i].isFinal) finalText += t;
      else interim += t;
    }
    h.onPartial?.((finalText + ' ' + interim).trim());
  };
  rec.onerror = (ev: any) => {
    const map: Record<string, string> = {
      'not-allowed': 'Permiso de micrófono denegado. Habilítelo en el navegador.',
      'no-speech': 'No se detectó voz. Intente de nuevo.',
      network: 'El reconocimiento de voz del navegador requiere conexión a internet.',
    };
    h.onError?.(map[ev.error] ?? `Error de reconocimiento: ${ev.error}`);
  };
  rec.onend = () => {
    if (finalText.trim()) h.onFinal(finalText.trim());
    h.onEnd?.();
  };
  rec.start();
  return () => {
    try {
      rec.stop();
    } catch {
      /* ya detenido */
    }
  };
}

let currentAudio: HTMLAudioElement | null = null;

export function stopSpeaking() {
  if (typeof window === 'undefined') return;
  if (ttsSupported()) window.speechSynthesis.cancel();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
}

/** Quita acotaciones escénicas entre paréntesis para que no se pronuncien. */
export const spokenText = (t: string) => t.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();

function pickBrowserVoice(gender: 'f' | 'm'): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('es'));
  const mx = voices.filter((v) => /mx|us|419/i.test(v.lang));
  const pool = mx.length ? mx : voices;
  const femaleHints = /(paulina|sabina|dalia|helena|laura|monica|mónica|female|mujer|elvira|lupe|francisca)/i;
  const maleHints = /(jorge|juan|diego|pablo|raul|raúl|male|hombre|alvaro|enrique|gerardo)/i;
  return pool.find((v) => (gender === 'f' ? femaleHints : maleHints).test(v.name)) ?? pool[0];
}

export async function speakText(text: string, voice: VoiceProfile, opts: { server: boolean; onEnd?: () => void }): Promise<'servidor' | 'navegador' | 'ninguno'> {
  const t = spokenText(text);
  if (!t) {
    opts.onEnd?.();
    return 'ninguno';
  }
  stopSpeaking();
  if (opts.server) {
    try {
      const res = await fetch('/api/tts', { method: 'POST', headers: await authHeaders(), body: JSON.stringify({ text: t, gender: voice.gender, voiceId: voice.providerVoiceId }) });
      if (res.ok && (res.headers.get('content-type') ?? '').startsWith('audio')) {
        const url = URL.createObjectURL(await res.blob());
        const audio = new Audio(url);
        currentAudio = audio;
        audio.onended = () => {
          URL.revokeObjectURL(url);
          opts.onEnd?.();
        };
        await audio.play();
        return 'servidor';
      }
    } catch {
      /* respaldo al navegador */
    }
  }
  if (!ttsSupported()) {
    opts.onEnd?.();
    return 'ninguno';
  }
  const u = new SpeechSynthesisUtterance(t);
  u.lang = 'es-MX';
  const v = pickBrowserVoice(voice.gender);
  if (v) u.voice = v;
  u.rate = voice.rate ?? 1;
  u.pitch = voice.pitch ?? 1;
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  window.speechSynthesis.speak(u);
  return 'navegador';
}
