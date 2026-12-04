import { HashRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { Shell } from './components/Shell';
import Overview from './pages/Overview';
import Usage from './pages/Usage';
import Agents from './pages/Agents';
import Investigation from './pages/Investigation';
import Optimisation from './pages/Optimisation';
import Forecast from './pages/Forecast';
import Roi from './pages/Roi';

// The hosted single-file demo keeps routes in memory; the full app uses hash URLs.
const Router = import.meta.env.VITE_STATIC_DEMO === '1' ? MemoryRouter : HashRouter;

export function App() {
  return (
    <Router>
      <Routes>
        <Route element={<Shell />}>
          <Route index element={<Overview />} />
          <Route path="usage" element={<Usage />} />
          <Route path="agents" element={<Agents />} />
          <Route path="investigation" element={<Investigation />} />
          <Route path="optimisation" element={<Optimisation />} />
          <Route path="forecast" element={<Forecast />} />
          <Route path="roi" element={<Roi />} />
          <Route path="*" element={<Overview />} />
        </Route>
      </Routes>
    </Router>
  );
}
