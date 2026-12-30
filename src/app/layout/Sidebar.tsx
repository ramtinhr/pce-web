import { PANEL_NAME } from '../panel';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import { useI18n } from '../../i18n';
import { useAuthStore, useCurrentAdmin } from '../../features/auth/store';
import { cx, initial } from '../../shared/lib';
import { Icon, LanguageToggle, LogoutIcon, ThemeToggle } from '../../shared/ui';
import { NAV, type NavItem } from './nav';
import { useShellStore } from './shellStore';

export function Sidebar({ activeHref, pathname }: { activeHref: string; pathname: string }) {
    const { t } = useI18n();
    const account=useCurrentAdmin();
    const groups=account?.roles.includes('admin')?NAV:NAV.map(g=>({...g,items:g.items.filter(i=>['/cash','/settings'].includes(i.href))})).filter(g=>g.items.length);
    const sidebar = useRef<HTMLElement>(null);
    const mobileOpen = useShellStore(s => s.sidebarOpen);
    const activeGroup = groups.find(group => group.items.some(item => item.href === activeHref))?.label;
    const [selection, setSelection] = useState({ pathname, expanded: activeGroup });
    if (selection.pathname !== pathname) {
        setSelection({ pathname, expanded: activeGroup });
    }
    const expandedGroup = selection.expanded;

    useEffect(() => {
        if (!mobileOpen || !window.matchMedia('(max-width: 980px)').matches) return;
        const nav = sidebar.current;
        (nav?.querySelector<HTMLElement>('.nav-link.active:not([hidden] *)') ??
            nav?.querySelector<HTMLElement>('.nav-section.current') ??
            nav?.querySelector<HTMLElement>('.nav-link'))?.focus();
    }, [mobileOpen]);

    function close() {
        if (!useShellStore.getState().sidebarOpen) return;
        useShellStore.getState().setSidebarOpen(false);
        document.getElementById('sidebar-toggle')?.focus();
    }

    function renderLink(item: NavItem, icon?: ReactNode) {
        const active = item.href === activeHref;
        return (
            <Link to={item.href} onClick={close} className={cx('nav-link', active && 'active')}
                  aria-current={item.href === pathname ? 'page' : undefined}>
                {icon}
                <span>{t(item.label)}</span>
            </Link>
        );
    }

    return (
        <aside id="app-sidebar" className="sidebar" ref={sidebar} onKeyDown={event => {
            if (event.key === 'Escape' && mobileOpen && !event.defaultPrevented) close();
        }}>
            <div className="sidebar-brand">
                <div className="brand-mark" dir="ltr" aria-hidden="true">PCE</div>
                <div>
                    <h1>{PANEL_NAME}</h1>
                    <div className="sub">{t('shell.brandSub')}</div>
                </div>
            </div>
            <nav className="nav" aria-label={t('nav.label')}>
                <ul className="nav-list">
                    {groups.map(group => {
                        const expanded = expandedGroup === group.label;
                        const submenuId = `submenu-${group.label.replaceAll('.', '-')}`;
                        return (
                            <li key={group.label}>
                                {group.items.length === 1 ? renderLink(group.items[0], group.icon) : <>
                                    <button type="button"
                                            className={cx('nav-link nav-section', group.label === activeGroup && 'current')}
                                            aria-expanded={expanded} aria-controls={submenuId}
                                            onClick={() => setSelection({ pathname, expanded: expanded ? undefined : group.label })}>
                                        {group.icon}
                                        <span>{t(group.label)}</span>
                                        <span className="nav-chevron"><Icon size={14}><path d="m6 9 6 6 6-6" /></Icon></span>
                                    </button>
                                    <ul id={submenuId} className="nav-list nav-submenu" hidden={!expanded}>
                                        {group.items.map(item => <li key={item.href}>{renderLink(item)}</li>)}
                                    </ul>
                                </>}
                            </li>
                        );
                    })}
                </ul>
            </nav>
            <div className="sidebar-footer">
                <SidebarUser />
                <LanguageToggle />
                <ThemeToggle />
                <div className="sidebar-meta">{t('shell.tagline')}</div>
            </div>
        </aside>
    );
}

function SidebarUser() {
    const { t } = useI18n();
    const admin = useCurrentAdmin();
    const logout = useAuthStore((s) => s.logout);
    if (!admin) return null;
    return (
        <div className="sidebar-user">
            <span className="sidebar-user-avatar" aria-hidden="true">{initial(admin.username)}</span>
            <div className="sidebar-user-text">
                <span className="sidebar-user-name">{admin.username}</span>
                <span className="sidebar-user-role">{admin.roles.map(role=>t('wh.'+role)).join(' · ')}</span>
            </div>
            <button type="button" className="sidebar-logout" onClick={() => void logout()}
                    title={t('shell.signOut')} aria-label={t('shell.signOut')}>
                <LogoutIcon />
            </button>
        </div>
    );
}
