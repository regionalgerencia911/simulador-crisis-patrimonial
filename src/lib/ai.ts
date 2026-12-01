import { classifyHeuristic, getIntents } from '../engine/engine';
import type { Reply, Scenario, SessionState } from '../engine/types';
import { authHeaders } from './config';

/**
 * Orquestación de IA (cliente). La llave del proveedor vive SOLO en el servidor
 * (Netlify Function /api/ai). Si la IA no está disponible o falla, se usa el
 * clasificador heurístico y las líneas canónicas del escenario.
 */

function recentTranscript(state: SessionState, scenario: Scenario, n = 8) {
  return state.timeline
    .filter((e) => e.kind === 'participant' || e.kind === 'character')
    .slice(-n)
    .map((e) =>
      e.kind === 'participant'
        ? { speaker: 'Participante', text: e.text }
        : { speaker: scenario.characters.find((c) => c.id === (e as any).from)?.name ?? 'Personaje', text: (e as any).text },
    );
}

export async function classify(text: string, scenario: Scenario, state: SessionState, useAI: boolean): Promise<{ intents: string[]; source: 'ia' | 'heuristica' }> {
  const defs = getIntents(scenario);
  if (!useAI) return { intents: classifyHeuristic(text, defs), source: 'heuristica' };
  try {
    const ch = scenario.characters.find((c) => c.id === state.activeCharacter);
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        op: 'classify',
        utterance: text,
        interlocutor: ch ? `${ch.name} (${ch.role})` : 'Personaje',
        intents: defs.map((d) => ({ id: d.id, description: d.description })),
        transcript: recentTranscript(state, scenario, 6),
      }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const valid = new Set(defs.map((d) => d.id));
    return { intents: (j.intents as string[]).filter((i) => valid.has(i)), source: 'ia' };
  } catch {
    return { intents: classifyHeuristic(text, defs), source: 'heuristica' };
  }
}

/** Da voz natural al personaje usando únicamente las líneas y hechos autorizados por el motor. */
export async function speak(reply: Reply, scenario: Scenario, state: SessionState, useAI: boolean): Promise<{ text: string; source: 'ia' | 'guion' }> {
  const canonical = reply.lines.join(' ');
  if (!useAI) return { text: canonical, source: 'guion' };
  const ch = scenario.characters.find((c) => c.id === reply.character);
  if (!ch) return { text: canonical, source: 'guion' };
  const allowedFacts = scenario.facts.filter((f) => f.holder === ch.id && state.revealed[f.id] !== undefined).map((f) => f.text);
  try {
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers: await authHeaders(),
      body: JSON.stringify({
        op: 'speak',
        character: { name: ch.name, role: ch.role, persona: ch.persona },
        emotion: reply.emotion,
        guidance: reply.lines,
        isFallback: reply.isFallback,
        allowedFacts,
        transcript: recentTranscript(state, scenario, 8),
      }),
    });
    if (!res.ok) throw new Error(String(res.status));
    const j = await res.json();
    const text = String(j.text ?? '').trim();
    return text ? { text, source: 'ia' } : { text: canonical, source: 'guion' };
  } catch {
    return { text: canonical, source: 'guion' };
  }
}
