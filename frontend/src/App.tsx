import { BrowserRouter, NavLink, Route, Routes } from 'react-router-dom';
import { ListaSolicitudesPage } from './pages/ListaSolicitudesPage';
import { NuevaSolicitudPage } from './pages/NuevaSolicitudPage';
import { DetalleSolicitudPage } from './pages/DetalleSolicitudPage';
import { NotFoundPage } from './pages/NotFoundPage';

/**
 * Estructura de rutas de la SPA (react-router-dom v6).
 *   /                  → Lista de solicitudes
 *   /nueva             → Formulario nueva solicitud
 *   /solicitudes/:id   → Detalle
 *   *                  → 404
 */
export function App() {
  return (
    <BrowserRouter>
      <div className="app-shell">
        <nav className="app-nav" aria-label="Navegación principal">
          <span className="brand">Solicitudes de Correo</span>
          <NavLink to="/" end>
            Solicitudes
          </NavLink>
          <NavLink to="/nueva">Nueva solicitud</NavLink>
        </nav>

        <main>
          <Routes>
            <Route path="/" element={<ListaSolicitudesPage />} />
            <Route path="/nueva" element={<NuevaSolicitudPage />} />
            <Route path="/solicitudes/:id" element={<DetalleSolicitudPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </main>
      </div>
    </BrowserRouter>
  );
}

export default App;
