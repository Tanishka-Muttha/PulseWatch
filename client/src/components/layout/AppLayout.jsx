import { useCallback, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  AlertOctagon,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Server
} from 'lucide-react';
import { useAuth } from '../../hooks/useAuth';
import { getInitials } from '../../utils/formatters';

// Maps the current route pathname to a clean header title.
// Keeps the top header synchronized as the user navigates across pages.
function getPageTitle(pathname) {
  if (pathname === '/') {
    return 'Overview';
  }
  if (pathname.startsWith('/services/')) {
    return 'Service Details';
  }
  if (pathname.startsWith('/services')) {
    return 'Services';
  }
  if (pathname.startsWith('/incidents/')) {
    return 'Incident Details';
  }
  if (pathname.startsWith('/incidents')) {
    return 'Incidents';
  }
  return 'PulseWatch';
}

// Renders the fixed desktop sidebar, collapsible mobile drawer, and top header.
// Passes refreshKey and markRefreshed through Outlet context so pages sync with header refresh.
export function AppLayout() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [lastRefreshed, setLastRefreshed] = useState(new Date());

  const pageTitle = getPageTitle(location.pathname);

  // Triggers a manual refresh across the active page and updates the header timestamp.
  // Allows operators to pull fresh monitoring data on demand.
  function handleRefreshClick() {
    setRefreshKey((prev) => prev + 1);
    setLastRefreshed(new Date());
  }

  // Updates the last refreshed timestamp when a page completes background polling.
  // Keeps the header timestamp accurate during automatic 30-second refreshes.
  const markRefreshed = useCallback(function () {
  setLastRefreshed(new Date());
}, []);

  function handleLogoutClick() {
    logout();
    navigate('/login');
  }

  function closeSidebar() {
    setSidebarOpen(false);
  }

  return (
    <div className="app-shell">
      <div
        className={`sidebar-backdrop ${sidebarOpen ? 'open' : ''}`}
        onClick={closeSidebar}
      />

      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="sidebar-top">
          <NavLink to="/" className="brand-link" onClick={closeSidebar}>
            <div className="brand-icon">
              <Activity size={18} />
            </div>
            <span className="brand-name">PulseWatch</span>
          </NavLink>

          <nav className="nav-list" aria-label="Main navigation">
            <NavLink
              to="/"
              end
              onClick={closeSidebar}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <LayoutDashboard size={16} />
              <span>Overview</span>
            </NavLink>

            <NavLink
              to="/services"
              onClick={closeSidebar}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <Server size={16} />
              <span>Services</span>
            </NavLink>

            <NavLink
              to="/incidents"
              onClick={closeSidebar}
              className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
            >
              <AlertOctagon size={16} />
              <span>Incidents</span>
            </NavLink>
          </nav>
        </div>

        <div className="sidebar-bottom">
          <div className="user-chip">
            <div className="user-avatar">{getInitials(user?.name)}</div>
            <div className="user-meta">
              <div className="user-name">{user?.name}</div>
              <div className="user-role">{user?.role}</div>
            </div>
          </div>

          <button
            type="button"
            className="btn btn-sm"
            style={{ width: '100%', justifyContent: 'flex-start' }}
            onClick={handleLogoutClick}
          >
            <LogOut size={14} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <div className="main-area">
        <header className="top-header">
          <div className="header-left">
            <button
              type="button"
              className="menu-toggle"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Toggle navigation"
            >
              <Menu size={18} />
            </button>
            <h1 className="header-title">{pageTitle}</h1>
          </div>

          <div className="header-right">
            <span className="last-refreshed mono">
              Updated {lastRefreshed.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            <button type="button" className="btn btn-sm" onClick={handleRefreshClick}>
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet context={{ refreshKey, markRefreshed }} />
        </main>
      </div>
    </div>
  );
}
