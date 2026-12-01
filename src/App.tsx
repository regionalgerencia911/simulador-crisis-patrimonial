import type { ReactNode } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout';
import { useAuth } from './lib/auth';
import type { Role } from './lib/models';
import { Assign, Audit, Collaborators, Dashboard, Results, Settings } from './pages/Admin';
import { Home, Login, MyAssignments } from './pages/Basic';
import Report from './pages/Report';
import Scenarios from './pages/Scenarios';
import Simulation from './pages/Simulation';

/** Protección de rutas: requiere sesión y, opcionalmente, uno de los roles indicados. */
function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="empty">Cargando…</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (roles && !roles.includes(user.role)) return <Layout><div className="banner">No tiene permisos para acceder a esta sección.</div></Layout>;
  return <Layout>{children}</Layout>;
}

const STAFF: Role[] = ['admin', 'instructor'];
const VIEWERS: Role[] = ['admin', 'instructor', 'gerente'];

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Guard><Home /></Guard>} />
      <Route path="/mis-evaluaciones" element={<Guard><MyAssignments /></Guard>} />
      <Route path="/simulacion/:assignmentId" element={<Guard><Simulation /></Guard>} />
      <Route path="/practica/:scenarioId" element={<Guard roles={STAFF}><Simulation /></Guard>} />
      <Route path="/reporte/:id" element={<Guard><Report /></Guard>} />
      <Route path="/escenarios" element={<Guard><Scenarios /></Guard>} />
      <Route path="/panel" element={<Guard roles={VIEWERS}><Dashboard /></Guard>} />
      <Route path="/resultados" element={<Guard roles={VIEWERS}><Results /></Guard>} />
      <Route path="/asignar" element={<Guard roles={STAFF}><Assign /></Guard>} />
      <Route path="/colaboradores" element={<Guard roles={STAFF}><Collaborators /></Guard>} />
      <Route path="/configuracion" element={<Guard roles={['admin']}><Settings /></Guard>} />
      <Route path="/auditoria" element={<Guard roles={['admin']}><Audit /></Guard>} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
