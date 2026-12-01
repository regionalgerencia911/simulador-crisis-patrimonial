import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { DIFF_LABELS, MODALITY_LABELS, Modal, RiskBadge } from '../components/Layout';
import {
  addLogEntry,
  answerCall,
  appendCharacterLine,
  charName,
  createSession,
  endSession,
  getActions,
  hangUp,
  performAction,
  processUtterance,
  shouldEnd,
  switchTo,
  tick,
} from '../engine/engine';
import { evaluate } from '../engine/evaluate';
import type { ActionDef, Difficulty, Modality, Reply, Scenario, SessionState, TimelineEntry } from '../engine/types';
import { classify, speak } from '../lib/ai';
import { useAuth } from '../lib/auth';
import { getCapabilities, repo, type ServerCapabilities } from '../lib/config';
import { fmtDuration, useCatalog } from '../lib/hooks';
import type { Assignment, ResultRecord } from '../lib/models';
import { uid } from '../lib/repo';
import { speakText, startListening, stopSpeaking, sttSupported, ttsSupported } from '../lib/voice';

type Phase = 'loading' | 'brief' | 'live' | 'closing' | 'saving' | 'error';

const CATEGORY_LABELS: Record<ActionDef['category'], string> = {
  escalamiento: 'Escalamiento',
  protocolo: 'Protocolos',
  coordinacion: 'Coordinación externa e interna',
  recursos: 'Recursos de seguridad',
  comunicacion: 'Comunicación',
  riesgo: 'Control de riesgo',
};

/** Timbre de llamada entrante generado con Web Audio (sin archivos externos). */
function useRinger() {
  const ctxRef = useRef<AudioContext | null>(null);
  const timer = useRef<number | null>(null);
  const stop = useCallback(() => {
    if (timer.current) window.clearInterval(timer.current);
    timer.current = null;
  }, []);
  const start = useCallback(() => {
    if (timer.current) return;
    try {
      ctxRef.current = ctxRef.current ?? new AudioContext();
      const ring = () => {
        const ctx = ctxRef.current!;
        [0, 0.45].forEach((offset) => {
          const o = ctx.createOscillator();
          const g = ctx.createGain();
          o.frequency.value = 440;
          o.connect(g).connect(ctx.destination);
          g.gain.setValueAtTime(0.0001, ctx.currentTime + offset);
          g.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + offset + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + offset + 0.35);
          o.start(ctx.currentTime + offset);
          o.stop(ctx.currentTime + offset + 0.4);
        });
      };
      ring();
      timer.current = window.setInterval(ring, 2500);
    } catch {
      /* audio no disponible */
    }
  }, []);
  useEffect(() => stop, [stop]);
  return { start, stop };
}

export default function Simulation() {
  const { assignmentId, scenarioId } = useParams();
  const [params] = useSearchParams();
  const nav = useNavigate();
  const { user } = useAuth();
  const cat = useCatalog();
  const [phase, setPhase] = useState<Phase>('loading');
  const [err, setErr] = useState('');
  const [assignment, setAssignment] = useState<Assignment | null>(null);
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [caps, setCaps] = useState<ServerCapabilities>({ reachable: false, ai: false, tts: false });
  const [state, setState] = useState<SessionState | null>(null);
  const stateRef = useRef<SessionState | null>(null);
  const [now, setNow] = useState(Date.now());
  const [input, setInput] = useState('');
  const [partial, setPartial] = useState('');
  const [listening, setListening] = useState(false);
  const stopListenRef = useRef<() => void>(() => {});
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState<string | null>(null);
  const [voiceOn, setVoiceOn] = useState(true);
  const [noteFor, setNoteFor] = useState<ActionDef | null>(null);
  const [note, setNote] = useState('');
  const [logText, setLogText] = useState('');
  const [closure, setClosure] = useState('');
  const [tab, setTab] = useState<'acciones' | 'canales' | 'bitacora'>('acciones');
  const transcriptRef = useRef<HTMLDivElement>(null);
  const speechQueue = useRef<Promise<void>>(Promise.resolve());
  const ringer = useRinger();

  // ── Carga
  useEffect(() => {
    if (!cat.data || !user) return;
    (async () => {
      try {
        let sc: Scenario | undefined;
        let a: Assignment | null = null;
        if (assignmentId) {
          a = (await repo.getAssignment(assignmentId)) ?? null;
          if (!a) throw new Error('Asignación no encontrada.');
          if (a.participantId !== user.id) throw new Error('Esta evaluación está asignada a otro colaborador.');
          if (a.status === 'completada') throw new Error('Esta evaluación ya fue completada.');
          sc = cat.data!.find(a.scenarioId);
        } else if (scenarioId) {
          if (!['admin', 'instructor'].includes(user.role)) throw new Error('La práctica libre está disponible solo para instructores.');
          sc = cat.data!.find(scenarioId);
          a = {
            id: '',
            scenarioId: scenarioId,
            participantId: user.id,
            difficulty: (params.get('d') as Difficulty) || 'intermedio',
            modality: (params.get('m') as Modality) || 'llamada',
            durationMin: sc?.durationMin ?? 12,
            objectives: [],
            status: 'pendiente',
            isRecovery: false,
            createdBy: user.id,
            createdAt: new Date().toISOString(),
          };
        }
        if (!sc || !sc.playable) throw new Error('El escenario no está disponible para simulación.');
        setScenario(sc);
        setAssignment(a);
        setCaps(await getCapabilities());
        setPhase('brief');
      } catch (e) {
        setErr((e as Error).message);
        setPhase('error');
      }
    })();
  }, [cat.data, user, assignmentId, scenarioId, params]);

  const commit = useCallback((s: SessionState) => {
    stateRef.current = s;
    setState(s);
  }, []);

  const useAI = caps.ai;
  const reunion = assignment?.modality === 'reunion';

  /** Genera (IA o guion) y presenta las respuestas de los personajes; las reproduce en voz si aplica. */
  const handleReplies = useCallback(
    async (replies: Reply[]) => {
      if (!scenario) return;
      for (const r of replies) {
        const ch = scenario.characters.find((c) => c.id === r.character);
        if (!ch || r.lines.length === 0) continue;
        const cur = stateRef.current!;
        const { text } = await speak(r, scenario, cur, useAI);
        commit(appendCharacterLine(stateRef.current!, r.character, text, r.lines));
        const audible = voiceOn && (reunion || stateRef.current!.activeCharacter === r.character);
        if (audible) {
          speechQueue.current = speechQueue.current.then(
            () =>
              new Promise<void>((resolve) => {
                setSpeaking(r.character);
                speakText(text, ch.voice, {
                  server: caps.tts,
                  onEnd: () => {
                    setSpeaking(null);
                    resolve();
                  },
                }).then((mode) => mode === 'ninguno' && (setSpeaking(null), resolve()));
              }),
          );
        }
      }
    },
    [scenario, useAI, voiceOn, reunion, caps.tts, commit],
  );

  // ── Reloj del escenario
  useEffect(() => {
    if (phase !== 'live' || !scenario) return;
    const id = window.setInterval(() => {
      const cur = stateRef.current;
      if (!cur) return;
      setNow(Date.now());
      const r = tick(cur, scenario, Date.now());
      if (r.newEntries.length || r.replies.length || r.state.pendingCalls.length !== cur.pendingCalls.length) {
        commit(r.state);
        handleReplies(r.replies);
      }
      if (shouldEnd(r.state)) setPhase('closing');
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, scenario, commit, handleReplies]);

  // ── Timbre mientras haya llamadas entrantes
  useEffect(() => {
    if (phase === 'live' && state && state.pendingCalls.length > 0) ringer.start();
    else ringer.stop();
  }, [phase, state?.pendingCalls.length, ringer, state]);

  useEffect(() => {
    transcriptRef.current?.scrollTo({ top: transcriptRef.current.scrollHeight, behavior: 'smooth' });
  }, [state?.timeline.length]);

  useEffect(() => () => {
    stopSpeaking();
    stopListenRef.current();
  }, []);

  // ── Operaciones
  const start = async () => {
    if (!scenario || !assignment || !user) return;
    const s = createSession(scenario, { difficulty: assignment.difficulty, modality: assignment.modality, durationMin: assignment.durationMin, objectives: assignment.objectives }, Date.now());
    commit(s);
    setNow(Date.now());
    setPhase('live');
    if (assignment.id) await repo.saveAssignment({ ...assignment, status: 'en_curso' });
    await repo.audit({ id: user.id, name: user.name }, 'inicio_simulacion', `${scenario.code} · ${assignment.difficulty}`);
    const r = tick(s, scenario, Date.now());
    commit(r.state);
  };

  const answer = async (charId: string) => {
    if (!scenario || !stateRef.current) return;
    const r = answerCall(stateRef.current, scenario, charId, Date.now());
    commit(r.state);
    await handleReplies(r.replies);
  };

  const take = (charId: string) => {
    if (!scenario || !stateRef.current) return;
    stopSpeaking();
    commit(switchTo(stateRef.current, scenario, charId, Date.now()).state);
  };

  const hang = () => {
    if (!scenario || !stateRef.current) return;
    stopSpeaking();
    commit(hangUp(stateRef.current, scenario, Date.now()).state);
  };

  const send = async (raw?: string) => {
    const text = (raw ?? input).trim();
    if (!text || !scenario || !stateRef.current || busy) return;
    setInput('');
    setPartial('');
    setBusy(true);
    try {
      stopSpeaking();
      const { intents } = await classify(text, scenario, stateRef.current, useAI);
      const r = processUtterance(stateRef.current, scenario, text.slice(0, 1500), intents, Date.now());
      commit(r.state);
      await handleReplies(r.replies);
      if (shouldEnd(r.state)) setPhase('closing');
    } finally {
      setBusy(false);
    }
  };

  const toggleMic = () => {
    if (listening) {
      stopListenRef.current();
      return;
    }
    setPartial('');
    setListening(true);
    stopListenRef.current = startListening({
      onPartial: setPartial,
      onFinal: (t) => send(t),
      onError: (m) => setPartial(`⚠ ${m}`),
      onEnd: () => setListening(false),
    });
  };

  const doAction = async (a: ActionDef, n?: string) => {
    if (!scenario || !stateRef.current) return;
    const r = performAction(stateRef.current, scenario, a.id, n, Date.now());
    commit(r.state);
    setNoteFor(null);
    setNote('');
    await handleReplies(r.replies);
    if (shouldEnd(r.state)) setPhase('closing');
  };

  const addLog = () => {
    if (!scenario || !stateRef.current || !logText.trim()) return;
    commit(addLogEntry(stateRef.current, scenario, logText, Date.now()).state);
    setLogText('');
  };

  const finalize = async () => {
    if (!scenario || !stateRef.current || !user || !assignment) return;
    setPhase('saving');
    stopSpeaking();
    ringer.stop();
    const final = endSession(stateRef.current, scenario, Date.now(), closure);
    const settings = cat.data!.settings;
    const evaluation = evaluate(final, scenario, settings);
    const rec: ResultRecord = {
      id: uid(),
      assignmentId: assignment.id || null,
      participantId: user.id,
      participant: { name: user.name, position: user.position, region: user.region, site: user.site },
      scenarioId: scenario.id,
      scenarioName: `${scenario.code} · ${scenario.name}`,
      difficulty: assignment.difficulty,
      startedAt: new Date(final.startedAt).toISOString(),
      endedAt: new Date().toISOString(),
      durationSec: final.elapsed,
      score: evaluation.score,
      passed: evaluation.passed,
      outcome: evaluation.outcome.label,
      criticalCount: evaluation.criticalErrors.length,
      evaluation,
      state: final,
      conversationMode: useAI ? 'ia' : 'demo',
    };
    try {
      await repo.saveResult(rec);
      if (assignment.id) await repo.saveAssignment({ ...assignment, status: 'completada' });
      await repo.audit({ id: user.id, name: user.name }, 'fin_simulacion', `${scenario.code} · ${evaluation.score} pts · ${evaluation.passed ? 'aprobado' : 'no aprobado'}`);
      nav(`/reporte/${rec.id}`, { replace: true });
    } catch (e) {
      setErr(`No se pudo guardar el resultado: ${(e as Error).message}`);
      setPhase('closing');
    }
  };

  const actions = useMemo(() => (scenario ? getActions(scenario) : []), [scenario]);
  const grouped = useMemo(() => {
    const g: Record<string, ActionDef[]> = {};
    actions.forEach((a) => (g[a.category] = [...(g[a.category] ?? []), a]));
    return g;
  }, [actions]);

  // ── Render
  if (phase === 'loading' || cat.loading) return <div className="empty">Cargando simulación…</div>;
  if (phase === 'error') return <div className="banner">{err}</div>;
  if (!scenario || !assignment) return null;

  if (phase === 'brief') {
    return (
      <div className="card" style={{ maxWidth: 760 }}>
        <div className="row between">
          <h1>{scenario.code} · Ejercicio de simulación</h1>
          <RiskBadge risk={scenario.risk} />
        </div>
        <p className="muted">
          {DIFF_LABELS[assignment.difficulty]} · {MODALITY_LABELS[assignment.modality]} · Duración máxima {assignment.durationMin} min
          {assignment.isRecovery && ' · Evaluación de recuperación'}
        </p>
        <h3 style={{ marginTop: 16 }}>Situación inicial</h3>
        <p>{scenario.briefing}</p>
        {assignment.objectives.length > 0 && (
          <>
            <h3>Objetivos indicados por su instructor</h3>
            <ul>{assignment.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          </>
        )}
        <h3>Cómo funciona</h3>
        <ul className="muted">
          <li>Recibirá una comunicación entrante. Conduzca la conversación con sus propias palabras (voz o texto).</li>
          <li>Ejecute acciones operativas desde la consola y registre la bitácora. Todas las comunicaciones son simuladas.</li>
          <li>Pueden ocurrir eventos inesperados. Sus decisiones cambian la evolución del escenario.</li>
          <li>Al terminar, cierre el incidente con un resumen. Se generará su reporte de evaluación.</li>
        </ul>
        <div className="banner info" style={{ margin: '14px 0' }}>
          <b>Conversación:</b>{' '}
          {useAI
            ? 'personajes interpretados con IA (Claude) dentro de los hechos que controla el motor del escenario.'
            : 'MODO DEMOSTRACIÓN — la IA no está configurada: los personajes responden con el guion del escenario y sus frases se interpretan por palabras clave. No equivale a una conversación con IA.'}
          <br />
          <b>Voz:</b>{' '}
          {caps.tts ? 'voz natural del proveedor configurado (ElevenLabs).' : ttsSupported() ? 'voz sintética del navegador.' : 'no disponible en este navegador (solo texto).'}{' '}
          {sttSupported() ? 'Puede responder hablando con el micrófono.' : 'Su navegador no permite dictado; responda por texto.'}
        </div>
        <p className="muted" style={{ fontSize: 12 }}>
          Personajes, lugares y datos son ficticios. La sesión y la transcripción se almacenan para fines de evaluación conforme a la política de retención.
        </p>
        <div className="row">
          <button className="btn primary" onClick={start}>Iniciar simulación</button>
          <button className="btn ghost" onClick={() => nav(-1)}>Cancelar</button>
        </div>
      </div>
    );
  }

  const s = state!;
  const elapsed = Math.max(0, Math.round((now - s.startedAt) / 1000));
  const remaining = Math.max(0, s.config.durationMin * 60 - elapsed);
  const active = scenario.characters.find((c) => c.id === s.activeCharacter);
  const activeDisconnected = !!active && s.disconnected.includes(active.id);
  const lines = scenario.characters.filter((c) => s.flags.includes(`contesto_${c.id}`));
  const feed = s.timeline.filter((e): e is Extract<TimelineEntry, { kind: 'event' }> => e.kind === 'event');
  const logs = s.timeline.filter((e) => e.kind === 'log');
  const firstCall = s.pendingCalls.length > 0 && !s.activeCharacter && lines.length === 0;
  const initials = (n: string) => n.replace(/^(Lic\.|Ing\.|Sra\.)\s*/, '').split(' ').map((p) => p[0]).slice(0, 2).join('');

  return (
    <div>
      <div className="crisis-strip">
        <span className="pulse" />
        <b>CRISIS ACTIVA</b>
        <span className="muted">{scenario.code}</span>
        <span className="mono">⏱ {fmtDuration(elapsed)}</span>
        <span className={`mono ${remaining < 120 ? '' : 'muted'}`} style={{ color: remaining < 120 ? 'var(--amber)' : undefined }}>
          Restante {fmtDuration(remaining)}
        </span>
        <span className="badge">{useAI ? 'IA: Claude' : 'Modo demostración'}</span>
        <div style={{ marginLeft: 'auto' }} className="row">
          <label className="row" style={{ margin: 0, gap: 6, cursor: 'pointer' }}>
            <input type="checkbox" style={{ width: 'auto' }} checked={voiceOn} onChange={(e) => { setVoiceOn(e.target.checked); if (!e.target.checked) stopSpeaking(); }} />
            Voz
          </label>
          <button className="btn sm danger" onClick={() => setPhase('closing')}>Cerrar incidente</button>
        </div>
      </div>

      {s.pendingCalls.length > 0 && !firstCall &&
        s.pendingCalls.map((id) => (
          <div className="pending-call" key={id}>
            <div>
              <b>📞 Llamada entrante:</b> {charName(scenario, id)} <span className="muted">· {scenario.characters.find((c) => c.id === id)?.role}</span>
              {s.activeCharacter && <div className="muted" style={{ fontSize: 12 }}>Al contestar, {charName(scenario, s.activeCharacter)} quedará en espera.</div>}
            </div>
            <button className="btn success" onClick={() => answer(id)}>Contestar</button>
          </div>
        ))}

      <div className="sim">
        <div>
          <div className="phone">
            {firstCall ? (
              <div className="ringing">
                <div className="avatar">📞</div>
                <h2>Llamada entrante</h2>
                <p className="muted">Línea de Seguridad Patrimonial · Identificador no disponible</p>
                <button className="answer-btn" onClick={() => answer(s.pendingCalls[0])} aria-label="Responder llamada">Contestar</button>
              </div>
            ) : reunion ? (
              <>
                <div className="row between" style={{ marginBottom: 10 }}>
                  <b>Sala de crisis (simulada)</b>
                  <span className="muted" style={{ fontSize: 12 }}>Seleccione a quién se dirige</span>
                </div>
                <div className="tiles">
                  {lines.map((c) => (
                    <div key={c.id} className={`tile ${s.activeCharacter === c.id ? 'on' : ''}`} onClick={() => take(c.id)} role="button" tabIndex={0}>
                      <div className={`avatar ${speaking === c.id ? 'speaking' : ''}`}>{initials(c.name)}</div>
                      <div style={{ fontSize: 13, fontWeight: 600 }}>{c.name}</div>
                      <div className="muted" style={{ fontSize: 11 }}>{s.disconnected.includes(c.id) ? 'Sin conexión' : c.role}</div>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <>
                <div className="caller">
                  <div className={`avatar ${speaking && speaking === active?.id ? 'speaking' : ''}`}>{active ? initials(active.name) : '—'}</div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 650 }}>{active ? active.name : 'Sin llamada activa'}</div>
                    <div className="muted" style={{ fontSize: 12.5 }}>{active?.role ?? 'Seleccione una línea para continuar'}</div>
                    {active && (
                      <span className={`conn ${activeDisconnected ? 'bad' : 'ok'}`}>
                        <span className="dot" /> {activeDisconnected ? 'Sin comunicación' : speaking === active.id ? 'Hablando…' : 'Conectado'}
                      </span>
                    )}
                  </div>
                  {active && <button className="btn sm hang-btn" onClick={hang}>Colgar</button>}
                </div>
                {lines.length > 1 && (
                  <div className="row" style={{ marginTop: 12 }}>
                    <span className="muted" style={{ fontSize: 12 }}>Líneas:</span>
                    {lines.map((c) => (
                      <button key={c.id} className={`btn sm ${s.activeCharacter === c.id ? 'primary' : ''}`} onClick={() => take(c.id)} disabled={s.activeCharacter === c.id}>
                        {c.name}{s.disconnected.includes(c.id) ? ' · sin señal' : s.activeCharacter === c.id ? '' : ' · en espera'}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {!firstCall && (<><div className="transcript" ref={transcriptRef} aria-live="polite">
              {s.timeline
                .filter((e) => e.kind === 'participant' || e.kind === 'character' || (e.kind === 'system' && e.severity !== 'info'))
                .map((e, i) =>
                  e.kind === 'participant' ? (
                    <div key={i} className="msg me"><span className="who">Usted → {charName(scenario, e.to)} · {fmtDuration(e.t)}</span>{e.text}</div>
                  ) : e.kind === 'character' ? (
                    <div key={i} className="msg them"><span className="who">{charName(scenario, e.from)} · {fmtDuration(e.t)}</span>{e.text}</div>
                  ) : e.kind === 'system' ? (
                    <div key={i} className={`msg sys ${e.severity}`}>{e.text}</div>
                  ) : null,
                )}
              {busy && <div className="msg sys">…</div>}
            </div>

            <form className="composer" onSubmit={(e) => { e.preventDefault(); send(); }}>
              {sttSupported() && (
                <button type="button" className={`mic ${listening ? 'on' : ''}`} onClick={toggleMic} disabled={!s.activeCharacter || busy} aria-label={listening ? 'Detener micrófono' : 'Hablar'} title="Hablar">
                  🎙
                </button>
              )}
              <input
                value={listening ? partial : input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={s.activeCharacter ? (listening ? 'Escuchando…' : 'Escriba lo que diría…') : 'Conteste o tome una línea para hablar'}
                disabled={!s.activeCharacter || listening}
                maxLength={1500}
                aria-label="Mensaje al personaje"
              />
              <button className="btn primary" disabled={!s.activeCharacter || busy || listening || !input.trim()}>Enviar</button>
            </form>
            {!listening && partial.startsWith('⚠') && <small style={{ color: 'var(--amber)' }}>{partial}</small>}</>)}
          </div>
        </div>

        <div className="card" style={{ padding: 12 }}>
          <div className="tabs">
            <button className={tab === 'acciones' ? 'on' : ''} onClick={() => setTab('acciones')}>Consola de acciones</button>
            <button className={tab === 'canales' ? 'on' : ''} onClick={() => setTab('canales')}>Canales {feed.length > 0 && <span className="badge blue">{feed.length}</span>}</button>
            <button className={tab === 'bitacora' ? 'on' : ''} onClick={() => setTab('bitacora')}>Bitácora {logs.length > 0 && <span className="badge">{logs.length}</span>}</button>
          </div>
          {tab === 'acciones' && (
            <div className="stack">
              <small>Acciones simuladas. Ninguna realiza comunicaciones reales.</small>
              {Object.entries(grouped).map(([catKey, list]) => (
                <div key={catKey}>
                  <h3 style={{ fontSize: 11, margin: '8px 0 6px' }}>{CATEGORY_LABELS[catKey as ActionDef['category']]}</h3>
                  <div className="actions-grid">
                    {list.map((a) => (
                      <button key={a.id} className={`btn action ${s.actionsDone[a.id] !== undefined ? 'done' : ''}`} title={a.description} onClick={() => (a.requiresNote ? setNoteFor(a) : doAction(a))}>
                        {s.actionsDone[a.id] !== undefined ? '✓ ' : ''}{a.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
          {tab === 'canales' && (
            <div className="feed">
              {feed.length === 0 && <div className="empty">Sin mensajes, alertas ni reportes.</div>}
              {[...feed].reverse().map((e, i) => (
                <div key={i} className={`feed-item ${e.channel}`}>
                  <div className="row between"><b>{e.title}</b><span className="t mono">{fmtDuration(e.t)}</span></div>
                  <div className="t">{e.from}</div>
                  <div>{e.body}</div>
                  {e.imageCaption && <div className="photo">🖼 {e.imageCaption}</div>}
                </div>
              ))}
            </div>
          )}
          {tab === 'bitacora' && (
            <div>
              <textarea rows={3} value={logText} onChange={(e) => setLogText(e.target.value)} placeholder="Hora, hecho, fuente, acción tomada…" maxLength={2000} aria-label="Registro de bitácora" />
              <button className="btn sm primary" style={{ marginTop: 6 }} onClick={addLog} disabled={!logText.trim()}>Registrar</button>
              <div className="feed" style={{ marginTop: 10 }}>
                {[...logs].reverse().map((e, i) => (
                  <div key={i} className="feed-item"><span className="t mono">{fmtDuration(e.t)}</span> {(e as any).text}</div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {noteFor && (
        <Modal title={noteFor.label} onClose={() => setNoteFor(null)}>
          <p className="muted">{noteFor.description}</p>
          <div className="field">
            <label>¿Qué información transmite?</label>
            <textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} autoFocus />
          </div>
          <div className="row">
            <button className="btn primary" onClick={() => doAction(noteFor, note)} disabled={note.trim().length < 5}>Ejecutar (simulado)</button>
            <button className="btn ghost" onClick={() => setNoteFor(null)}>Cancelar</button>
          </div>
        </Modal>
      )}

      {(phase === 'closing' || phase === 'saving') && (
        <Modal title="Cierre del incidente" onClose={phase === 'closing' && !shouldEnd(s) ? () => setPhase('live') : undefined}>
          {shouldEnd(s) && <div className="banner" style={{ marginBottom: 10 }}>{s.endReason ?? 'El escenario ha concluido.'}</div>}
          <p className="muted">Redacte el resumen de cierre: situación, acciones realizadas, estatus actual y seguimiento pendiente. Forma parte de la evaluación.</p>
          <textarea rows={6} value={closure} onChange={(e) => setClosure(e.target.value)} maxLength={4000} autoFocus aria-label="Resumen de cierre" />
          <small>{closure.trim().length} caracteres</small>
          {err && <div className="banner" style={{ marginTop: 8 }}>{err}</div>}
          <div className="row" style={{ marginTop: 10 }}>
            <button className="btn primary" onClick={finalize} disabled={phase === 'saving'}>{phase === 'saving' ? 'Guardando…' : 'Finalizar y generar reporte'}</button>
            {!shouldEnd(s) && phase === 'closing' && <button className="btn ghost" onClick={() => setPhase('live')}>Volver a la simulación</button>}
          </div>
        </Modal>
      )}
    </div>
  );
}
