'use client';
import { useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { Command, LibraryBig, Route, History, PanelLeftClose, Menu, X, LogOut, UserRound, ChevronRight } from 'lucide-react';
import { Login, useSession } from './session';
export function Shell({ children }: {
    children: ReactNode;
}) {
    const path = usePathname(), [open, setOpen] = useState(false);
    const { session, error, refresh, logout } = useSession();
    const track = path.match(/^\/tracks\/([^/]+)/)?.[1];
    const links = [{ href: '/', title: 'Practice library', icon: LibraryBig, active: path === '/' || (!path.endsWith('/map') && path.startsWith('/tracks/')) }, { href: track ? '/tracks/' + track + '/map' : '/roadmaps', title: 'Roadmaps', icon: Route, active: path.endsWith('/map') || path === '/roadmaps' }, { href: '/me/history', title: 'My history', icon: History, active: path === '/me/history' }];
    return <div className="shell"><a href="#content" className="skip">Skip to content</a>
  <header className="mobile"><Brand /><button aria-label={open ? 'Close navigation' : 'Open navigation'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button></header>
  <aside className={open ? 'sidebar shown' : 'sidebar'}><Brand /><nav aria-label="Main navigation">{links.map(({ href, title, icon: Icon, active }) => <Link key={title} href={href} onClick={() => setOpen(false)} aria-current={active ? 'page' : undefined}><Icon size={18}/>{title}{active && <ChevronRight size={15}/>}</Link>)}</nav>
  <div className="account"><UserRound size={20}/><div>{error ? <button onClick={() => void refresh()}>Retry account</button> : session?.user ? <><strong>{session.user.displayName}</strong><button onClick={() => void logout()}>Sign out <LogOut size={12}/></button></> : session ? <Login /> : <span>Loading account…</span>}</div></div></aside>
  <main id="content"><div className="topline"><PanelLeftClose size={16}/><span>Workspace</span><ChevronRight size={14}/><strong>{links.find(l => l.active)?.title ?? 'Exercise'}</strong></div>{children}</main></div>;
}
function Brand() { return <Link className="brand" aria-label="Fieldwork home" href="/"><span><Command size={22}/></span>Fieldwork</Link>; }
