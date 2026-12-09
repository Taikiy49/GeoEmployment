import React, { useEffect, useRef, useState } from 'react';
import { Menu, X, Lock } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';

function HeaderTrust({ desktop = false }) {
  return (
    <div className={desktop ? 'brand-masthead-trust brand-header-trust' : 'brand-masthead-trust'}>
      <Lock aria-hidden="true" />
      <span>Secure &amp; Confidential</span>
    </div>
  );
}

export default function Header() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const header = useRef(null);
  const menuButton = useRef(null);
  const location = useLocation();

  useEffect(() => { setMobileOpen(false); }, [location.key]);
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = event => {
      if (event.key === 'Escape') {
        setMobileOpen(false);
        menuButton.current?.focus();
      }
    };
    const onOutside = event => {
      if (!header.current?.contains(event.target)) setMobileOpen(false);
    };
    const desktop = window.matchMedia('(min-width: 1151px)');
    const onBreakpoint = () => { if (desktop.matches) setMobileOpen(false); };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onOutside);
    document.addEventListener('focusin', onOutside);
    desktop.addEventListener('change', onBreakpoint);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onOutside);
      document.removeEventListener('focusin', onOutside);
      desktop.removeEventListener('change', onBreakpoint);
    };
  }, [mobileOpen]);

  return (
    <header ref={header} className="brand-header">
      <a href="#main-content" className="sr-only z-50 rounded-md bg-white px-4 py-2 font-bold text-slate-950 focus:not-sr-only focus:absolute focus:left-4 focus:top-3">
        Skip to main content
      </a>
      <div className="brand-header-inner">
        {/* Logo */}
        <Link to="/" state={{ scrollToTop: true }} className="brand-logo" aria-label="Geolabs, Inc. careers home">
          <img
            src="/geolabs-50th-anniversary.png"
            alt=""
            width="906"
            height="300"
          />
        </Link>

        {/* Trust badge — Desktop */}
        <HeaderTrust desktop />

        {/* Mobile hamburger */}
        <button
          ref={menuButton}
          type="button"
          className="brand-menu-toggle"
          onClick={() => setMobileOpen(o => !o)}
          aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
          aria-expanded={mobileOpen}
          aria-controls={mobileOpen ? 'mobile-menu' : undefined}
        >
          {mobileOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div id="mobile-menu" className="brand-mobile-menu">
          <HeaderTrust />
        </div>
      )}
    </header>
  );
}
