import { useState, type ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { DEMO_MODE } from '../lib/config';
import { ROLE_LABELS } from '../lib/models';

export function Layout({ children }: { children: ReactNode }) {
  const { user, signOut, can } = useAuth();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  const link = (to: string, label: string) => (
    <NavLink to={to} end={to === '/'} onClick={() => setOpen(false)}>
      {label}
    </NavLink>
  );
  return (
    <div className="shell">
      <aside className={`side ${open ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">CSE</div>
          <div>
            <b>Centro de Simulación de Crisis</b>
            <span>Seguridad Patrimonial</span>
          </div>
        </div>
        <nav className="nav">
          {link('/', 'Inicio')}
          {link('/mis-evaluaciones', 'Mis evaluaciones')}
          {can('admin', 'instructor', 'gerente') && <div className="sep">Gestión</div>}
          {can('admin', 'instructor', 'gerente') && link('/panel', 'Panel de resultados')}
          {can('admin', 'instructor', 'gerente') && link('/resultados', 'Resultados y reportes')}
          {can('admin', 'instructor') && link('/asignar', 'Asignar evaluación')}
          {can('admin', 'instructor') && link('/colaboradores', 'Colaboradores')}
          {link('/escenarios', 'Catálogo de escenarios')}
          {can('admin') && <div className="sep">Administración</div>}
          {can('admin') && link('/configuracion', 'Configuración')}
          {can('admin') && link('/auditoria', 'Registro de actividad')}
        </nav>
        <div className="side-foot">
          <div>{user?.name}</div>
          <div className="muted">{user && ROLE_LABELS[user.role]}</div>
          <button className="btn sm ghost" style={{ marginTop: 8, paddingLeft: 0 }} onClick={signOut}>
            Cerrar sesión
          </button>
        </div>
      </aside>
      <div className="main">
        <div className="topbar no-print">
          <div className="row">
            <button className="btn sm menu-btn" aria-label="Menú" onClick={() => setOpen((o) => !o)}>
              ☰
            </button>
            <span className="muted" style={{ fontSize: 12 }}>{loc.pathname === '/' ? 'Inicio' : ''}</span>
          </div>
          <div className="row">
            {DEMO_MODE && <span className="badge amber" title="Supabase no configurado: los datos se guardan en este navegador">Modo demostración</span>}
            <span className="badge extcom">Comunicaciones externas: deshabilitadas</span>
          </div>
        </div>
        <div className="page">{children}</div>
      </div>
    </div>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose?: () => void }) {
  return (
    <div className="modal-bg" role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className="modal">
        <div className="row between" style={{ marginBottom: 10 }}>
          <h2 style={{ margin: 0 }}>{title}</h2>
          {onClose && (
            <button className="btn sm ghost" onClick={onClose} aria-label="Cerrar">
              ✕
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export const RiskBadge = ({ risk }: { risk: string }) => (
  <span className={`badge ${risk === 'critico' ? 'red' : risk === 'alto' ? 'amber' : 'blue'}`}>Riesgo {risk === 'critico' ? 'crítico' : risk}</span>
);

export const DIFF_LABELS: Record<string, string> = { basico: 'Básico', intermedio: 'Intermedio', avanzado: 'Avanzado' };
export const MODALITY_LABELS: Record<string, string> = { llamada: 'Llamada telefónica', reunion: 'Reunión virtual', multicanal: 'Multicanal' };
