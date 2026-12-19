'use client';

import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { BookOpen, ChevronRight, Compass, History, LayoutDashboard, Layers2, LibraryBig, LogOut, Menu, PanelsTopLeft, Route, UserRound, X } from 'lucide-react';
import { Button, IconButton } from './ui';
import { Login, useSession } from './session';
import { ThemeControl } from './theme';
import type { Theme } from './theme-preference';

function Brand({ onClick }: { onClick?: () => void }) {
    return (
        <Link className="brand" aria-label="Fieldwork home" href="/dashboard" onClick={onClick}>
            <span className="brand-mark"><Layers2 size={20} strokeWidth={2.2} aria-hidden="true" /></span>
            Fieldwork
        </Link>
    );
}

function wrapDrawerFocus(event: KeyboardEvent<HTMLDialogElement>) {
    if (event.key !== 'Tab') return;
    const controls = event.currentTarget.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)');
    const first = controls[0];
    const last = controls[controls.length - 1];
    if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
    }
}

function Account() {
    const { session, error, refresh, logout } = useSession();
    return (
        <div className="account">
            <span className="account-icon"><UserRound size={18} aria-hidden="true" /></span>
            <div>
                {error ? <Button onClick={() => void refresh()}>Retry account</Button>
                    : session?.user ? <>
                        <strong>{session.user.displayName}</strong>
                        <Button onClick={() => void logout()}>Sign out <LogOut size={12} aria-hidden="true" /></Button>
                    </>
                    : session ? <Login /> : <span>Loading account…</span>}
            </div>
        </div>
    );
}

export function Shell({ children, initialTheme }: { children: ReactNode; initialTheme: Theme }) {
    const path = usePathname();
    const workspace = path.startsWith('/exercises/');
    const track = path.match(/^\/tracks\/([^/]+)/)?.[1];
    const links = [
        { href: '/dashboard', title: 'Dashboard', icon: LayoutDashboard, active: path === '/dashboard' },
        { href: '/learn', title: 'Learn', icon: BookOpen, active: path === '/learn' || path.startsWith('/learn/') },
        { href: '/explore', title: 'Explore', icon: Compass, active: path === '/explore' || path.startsWith('/explore/') },
        { href: '/', title: 'Practice library', icon: LibraryBig, active: path === '/' || (!!track && !path.endsWith('/map')) },
        { href: track ? '/tracks/' + track + '/map' : '/roadmaps', title: 'Roadmaps', icon: Route, active: path.endsWith('/map') || path === '/roadmaps' },
        { href: '/me/history', title: 'My history', icon: History, active: path === '/me/history' },
    ];
    const title = links.find(link => link.active)?.title ?? (workspace ? 'Exercise workspace' : path.startsWith('/dev/') ? 'Design system' : 'Workspace');
    const [menuOpen, setMenuOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const dialog = useRef<HTMLDialogElement>(null);
    const closeButton = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!menuOpen || !dialog.current) return;
        if (!dialog.current.open) dialog.current.showModal();
        closeButton.current?.focus();

        // Desktop navigation takes over if a tablet or phone is resized with its drawer open.
        const desktop = window.matchMedia('(min-width: 761px)');
        const onResize = () => {
            if (desktop.matches && !workspace) closeMenu();
        };
        desktop.addEventListener('change', onResize);
        return () => desktop.removeEventListener('change', onResize);
    }, [menuOpen, workspace]);

    function closeMenu() {
        dialog.current?.close();
        setMenuOpen(false);
        if (trigger.current?.getClientRects().length) trigger.current.focus();
        else document.getElementById('content')?.focus({ preventScroll: true });
    }

    const navigation = (
        <>
            <div className="sidebar-head">
                {menuOpen && (
                    <IconButton ref={closeButton} className="drawer-close" label="Close navigation"
                        aria-controls="navigation-drawer" aria-expanded="true" onClick={closeMenu}>
                        <X size={20} aria-hidden="true" />
                    </IconButton>
                )}
                <Brand onClick={menuOpen ? closeMenu : undefined} />
            </div>
            <nav aria-label="Main navigation">
                {links.map(({ href, title, icon: Icon, active }) => (
                    <Link key={title} href={href} onClick={menuOpen ? closeMenu : undefined} aria-current={active ? 'page' : undefined}>
                        <Icon size={18} strokeWidth={1.7} aria-hidden="true" />
                        {title}
                    </Link>
                ))}
            </nav>
            <Account />
        </>
    );

    return (
        <div className={'shell' + (workspace ? ' shell-workspace' : '')}>
            <a href="#content" className="skip">Skip to content</a>
            {!menuOpen && <aside className="sidebar sidebar-static">{navigation}</aside>}
            <dialog ref={dialog} id="navigation-drawer" aria-label="Navigation" className="navigation-dialog"
                onClick={event => { if (event.target === dialog.current) closeMenu(); }}
                onKeyDown={wrapDrawerFocus} onCancel={event => { event.preventDefault(); closeMenu(); }}>
                {menuOpen && <div className="sidebar sidebar-drawer">{navigation}</div>}
            </dialog>
            <div className="shell-body">
                <header className="shell-header">
                    <div className="compact-nav">
                        <IconButton className="menu-trigger" ref={trigger} label="Open navigation"
                            aria-haspopup="dialog" aria-expanded={menuOpen} aria-controls="navigation-drawer"
                            onClick={() => setMenuOpen(true)}>
                            <Menu size={19} aria-hidden="true" />
                        </IconButton>
                        <Brand />
                    </div>
                    <div className="route-indicator">
                        <PanelsTopLeft size={16} aria-hidden="true" />
                        <span>Workspace</span><ChevronRight size={13} aria-hidden="true" /><strong>{title}</strong>
                    </div>
                    <ThemeControl initialTheme={initialTheme} />
                </header>
                <main id="content" tabIndex={-1}>{children}</main>
            </div>
        </div>
    );
}
