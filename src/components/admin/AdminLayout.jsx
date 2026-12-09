import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import * as Dropdown from '@radix-ui/react-dropdown-menu';
import {
  LayoutDashboard, Briefcase, Users,
  Menu, Shield, ChevronRight, ChevronUp, LogOut, X
} from 'lucide-react';
import { appClient } from '@/api/localClient';
import { BRAND_LOGO_URL } from '@/lib/brand';

const BASE_NAV = [
  { label: 'Overview', icon: LayoutDashboard, to: '/admin' },
  { label: 'Job Openings', icon: Briefcase, to: '/admin/jobs' },
  { label: 'Applications', icon: Users, to: '/admin/applications' },
];

function AdminBrand() {
  return (
    <div className="flex w-fit items-center gap-2.5" translate="no">
      <img src={BRAND_LOGO_URL} alt="" width={44} height={44} className="size-9 shrink-0 object-contain lg:size-11" />
      <span className="brand-group-title whitespace-nowrap text-white">Geolabs, Inc.</span>
    </div>
  );
}

function AccountMenu({ name }) {
  return (
    <Dropdown.Root modal={false}>
      <Dropdown.Trigger
        aria-label={name}
        className="group flex min-h-11 w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left hover:bg-white/10 focus-visible:ring-inset focus-visible:ring-brand-accent focus-visible:ring-offset-0 data-[state=open]:bg-white/10"
      >
        <span aria-hidden="true" className="flex size-7 shrink-0 items-center justify-center rounded-full border border-brand-accent/20 bg-brand-accent/10 text-xs font-semibold text-brand-accent">
          {name.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="brand-label block truncate text-white">{name}</span>
          <span className="brand-meta block text-[color:var(--brand-on-slate)]">HR Admin</span>
        </span>
        <ChevronUp aria-hidden="true" className="size-3.5 shrink-0 text-slate-300 group-data-[state=open]:rotate-180" />
      </Dropdown.Trigger>
      <Dropdown.Portal>
        <Dropdown.Content
          side="top"
          align="start"
          sideOffset={6}
          collisionPadding={8}
          className="z-50 w-[var(--radix-dropdown-menu-trigger-width)] max-w-[var(--radix-dropdown-menu-content-available-width)] rounded-lg border border-brand-line bg-white p-1.5 shadow-lg"
        >
          <Dropdown.Item
            onSelect={() => appClient.auth.logout()}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md px-2.5 text-sm font-semibold text-red-700 outline-none data-[highlighted]:bg-red-50 data-[highlighted]:ring-2 data-[highlighted]:ring-inset data-[highlighted]:ring-brand-focus"
          >
            <LogOut aria-hidden="true" className="size-4 shrink-0" />
            Sign Out
          </Dropdown.Item>
        </Dropdown.Content>
      </Dropdown.Portal>
    </Dropdown.Root>
  );
}

export default function AdminLayout({ children }) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);

  useEffect(() => {
    appClient.auth.me().then(u => setCurrentUser(u)).catch(() => {});
  }, []);

  const nav = BASE_NAV;

  const NavItem = ({ item }) => {
    const active = item.to === '/admin'
      ? location.pathname === '/admin'
      : location.pathname === item.to || location.pathname.startsWith(`${item.to}/`);
    return (
      <Link
        to={item.to}
        aria-current={active ? 'page' : undefined}
        onClick={() => setMobileOpen(false)}
        className={`brand-label flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 transition-colors motion-reduce:transition-none ${
          active
            ? 'bg-brand-accent text-brand border border-brand-accent'
            : 'border border-transparent text-[color:var(--brand-nav-text)] hover:bg-white/10 hover:text-white'
        }`}
      >
        <item.icon className={`w-4 h-4 flex-shrink-0 ${active ? 'text-brand' : ''}`} />
        {item.label}
        {active && <div className="ml-auto w-1.5 h-1.5 rounded-full bg-brand" />}
      </Link>
    );
  };

  const Sidebar = () => (
    <div className="flex flex-col h-full bg-brand border-r border-white/10 font-sans">
      <div className="flex justify-center border-b border-white/10 px-4 py-5">
        <AdminBrand />
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {nav.map(item => <NavItem key={item.to} item={item} />)}
      </nav>

      {/* User + Actions */}
      {currentUser && (
        <div className="px-3 pb-3 border-t border-white/10 pt-3 space-y-1">
          <AccountMenu name={currentUser.full_name || currentUser.email || 'HR account'} />
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            className="brand-label flex min-h-11 items-center gap-2 rounded-lg px-3 py-1.5 text-[color:var(--brand-nav-text)] transition-colors hover:bg-white/10 hover:text-white"
          >
            <Shield className="w-3.5 h-3.5" />
            Applicant Portal
            <ChevronRight className="w-3 h-3 ml-auto" />
          </a>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-56 fixed h-full z-20 shadow-sm">
        <Sidebar />
      </aside>

      {/* Mobile sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setMobileOpen(false)} />
          <aside className="absolute left-0 top-0 h-full w-56 z-50 shadow-2xl">
            <Sidebar />
          </aside>
          <button
            type="button"
            aria-label="Close navigation"
            onClick={() => setMobileOpen(false)}
            className="absolute left-60 top-4 z-50 grid size-11 place-items-center rounded-lg border border-white/10 bg-brand text-white focus-visible:ring-brand-accent"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Main content */}
      <div className="min-w-0 flex-1 lg:ml-56 flex flex-col min-h-screen">
        {/* Mobile topbar */}
        <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem] items-center border-b border-brand/40 bg-brand px-3 py-2 lg:hidden">
          <button type="button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)} className="flex size-11 items-center justify-center rounded-lg text-slate-200 hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-accent">
            <Menu aria-hidden="true" className="size-5" />
          </button>
          <div className="flex justify-center">
            <AdminBrand />
          </div>
        </div>

        <main className="w-full min-w-0 flex-1 px-3 py-6 font-sans lg:px-4">
          {children}
        </main>
      </div>
    </div>
  );
}
