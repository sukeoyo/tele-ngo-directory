import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../lib/auth.js";
import { BuildingIcon, InboxIcon, LogoutIcon, MenuIcon, MessageIcon, PlusIcon, SearchIcon, ShareIcon } from "./Icons.js";
import { FeedbackDialog } from "./FeedbackDialog.js";

const ShellContext = createContext<{ openMenu: () => void }>({ openMenu: () => {} });

/** The bar across the top of a page. Holds the menu button on small screens. */
export function Topbar({ children }: { children: ReactNode }) {
  const { openMenu } = useContext(ShellContext);
  return (
    <header className="topbar">
      <button type="button" className="icon-btn menu-button" onClick={openMenu} aria-label="Open menu">
        <MenuIcon size={18} />
      </button>
      {children}
    </header>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { session, signOut, demo } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setMenuOpen(false), [location.pathname]);

  return (
    <ShellContext.Provider value={{ openMenu: () => setMenuOpen(true) }}>
      <div className="shell">
        <nav className={menuOpen ? "sidebar open" : "sidebar"} aria-label="Main">
          <Link to="/" className="brand">
            <span className="brand-mark">
              <span />
            </span>
            <span className="brand-text">
              <strong>Tele-Upchaar</strong>
              <small>NGO Directory</small>
            </span>
          </Link>

          <div className="nav">
            <NavLink to="/" end className={({ isActive }) => (isActive || location.pathname.startsWith("/ngo/") ? "active" : "")}>
              <SearchIcon /> Find NGOs
            </NavLink>
            {session && (
              <>
                <div className="nav-label">Your NGO</div>
                <NavLink to="/my-ngo">
                  <BuildingIcon /> My NGO
                </NavLink>
                <NavLink to="/requests">
                  <InboxIcon /> Requests
                </NavLink>
                <NavLink to="/refer">
                  <ShareIcon /> Refer an NGO
                </NavLink>
              </>
            )}
          </div>

          <div className="sidebar-foot">
            <div className="nav">
              <button type="button" onClick={() => setFeedbackOpen(true)}>
                <MessageIcon /> Send feedback
              </button>
              {session ? (
                <button type="button" onClick={() => void signOut()}>
                  <LogoutIcon /> Sign out
                </button>
              ) : (
                <NavLink to="/sign-in">Sign in</NavLink>
              )}
            </div>
            {session ? (
              <div className="account" title={session.email}>
                {session.email}
              </div>
            ) : (
              <Link to="/list" className="btn btn-primary btn-block">
                <PlusIcon /> List your NGO
              </Link>
            )}
          </div>
        </nav>
        {menuOpen && <div className="backdrop" style={{ zIndex: 24 }} onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <div className="main">
          {demo && (
            <div className="demo-bar" role="note">
              Demo mode: sample data in memory, reset when the API restarts. Sign in with any email. Codes print in the API log.
            </div>
          )}
          {children}
        </div>
      </div>
      {feedbackOpen && <FeedbackDialog onClose={() => setFeedbackOpen(false)} />}
    </ShellContext.Provider>
  );
}
