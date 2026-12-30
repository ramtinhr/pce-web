import { HOME_PATH } from '../panel';
import type { ReactNode } from 'react';

import { Icon } from '../../shared/ui';

// The menu and the per-page title strip, keyed by URL path the same way the
// router is (App.tsx). A new page needs a route there and an entry here.

const icon = (paths: ReactNode) => <Icon>{paths}</Icon>;

export interface NavItem { href: string; label: string }
export interface NavGroup { label: string; icon: ReactNode; items: NavItem[] }

const item = (href: string, label: string): NavItem => ({ href, label });

const monitoring = icon(<><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M7 11h3l2-3 2 5 2-2h1M8 21h8M12 17v4" /></>);
const trading = icon(<><path d="M5 3v4m0 8v6m7-18v9m0 6v3m7-18v3m0 8v7" /><rect x="3" y="7" width="4" height="8" rx="1" /><rect x="10" y="12" width="4" height="6" rx="1" /><rect x="17" y="6" width="4" height="8" rx="1" /></>);
const finance = icon(<><path d="M20 8V6a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6" /><path d="M21 12h-5a2 2 0 0 0 0 4h5" /></>);
const activity = icon(<><path d="M3 4v16h18M7 15l4-5 4 2 5-6" /><path d="M16 6h4v4" /></>);
const diagnostics = icon(<><circle cx="10.5" cy="10.5" r="6.5" /><path d="m16 16 5 5M7 11h2l1.5-3 1.5 4 1-1h1" /></>);
const configuration = icon(<><path d="M4 6h16M4 12h16M4 18h16M8 3v6m8 0v6m-6 0v6" /></>);
const customers = icon(<><circle cx="9" cy="8" r="3" /><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6m2 3a4 4 0 0 1 3 4v2" /></>);
const moneyMovement = icon(<><path d="M3 8h17m-4-4 4 4-4 4M21 16H4m4-4-4 4 4 4" /></>);
const marketplace = icon(<><path d="M3 10l2-6h14l2 6M4 13v7h16v-7M9 20v-5h6v5M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0H3" /></>);

export const NAV: NavGroup[] = [
    {
        label: 'nav.group.monitor',
        icon: monitoring,
        items: [item('/dashboard', 'nav.overview'), item('/statistics', 'nav.statistics')],
    },
    {
        label: 'nav.group.trading',
        icon: trading,
        items: [item('/market', 'nav.market'), item('/manual-trade', 'nav.manualTrade')],
    },
    {
        label: 'nav.group.finance',
        icon: finance,
        items: [item('/balances', 'nav.balances'), item('/reconciliation', 'nav.reconciliation'), item('/profit', 'nav.profit')],
    },
    {
        label: 'nav.group.activity',
        icon: activity,
        items: [item('/orders', 'nav.orders'), item('/opportunities', 'nav.opportunities'), item('/missed-opportunities', 'nav.missed')],
    },
    {
        label: 'nav.group.diagnostics',
        icon: diagnostics,
        items: [item('/jobs', 'jobs.title'), item('/incidents', 'nav.incidents'), item('/order-audit', 'nav.orderAudit'), item('/request-logs', 'nav.requestLogs')],
    },
    {
        label: 'ops.customers',
        icon: customers,
        items: [item('/customers', 'customers.title'), item('/account-policy', 'policy.title'), item('/kyc', 'kyc.title'), item('/referrals', 'referrals.title'), item('/bank-accounts', 'ops.bank-accounts')],
    },
    {
        label: 'ops.money',
        icon: moneyMovement,
        items: ['withdrawals', 'cash', 'deposits', 'payments', 'ledger'].map(name => item(`/${name}`, `ops.${name}`)),
    },
    {
        label: 'ops.trading',
        icon: marketplace,
        items: [item('/auctions', 'ops.auctions'), item('/p2p', 'ops.p2p')],
    },
    {
        label: 'nav.group.configuration',
        icon: configuration,
        items: [item('/providers', 'nav.providers'), item('/admins', 'nav.admins'), item('/settings', 'security.title')],
    },
];

export interface PageMeta {
    title: string;
    subtitle: string;
    docTitle: string;
    /** The one shortcut link the page offers in its topbar. */
    link?: { href: string; label: string; to?: 'forward' | 'back' };
    /** Initial status-pill text key, until the page reports its own. */
    status?: string;
    /** The menu entry to highlight when the page is not itself in the menu. */
    nav?: string;
}

export const PAGES: Record<string, PageMeta> = {
    '/dashboard': { title: 'page.dashboard.title', subtitle: 'page.dashboard.sub', docTitle: 'dashboard.docTitle', link: { href: '/request-logs', label: 'nav.requestLogs', to: 'forward' } },
    '/statistics': { title: 'page.statistics.title', subtitle: 'page.statistics.sub', docTitle: 'stats.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/market': { title: 'page.market.title', subtitle: 'page.market.sub', docTitle: 'market.docTitle', status: 'status.connecting' },
    '/manual-trade': { title: 'page.manualTrade.title', subtitle: 'page.manualTrade.sub', docTitle: 'manual.docTitle', status: 'status.loading' },
    '/incidents': { title: 'page.incidents.title', subtitle: 'page.incidents.sub', docTitle: 'incidents.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/balances': { title: 'page.balances.title', subtitle: 'page.balances.sub', docTitle: 'balances.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/reconciliation': { title: 'page.reconciliation.title', subtitle: 'page.reconciliation.sub', docTitle: 'recon.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/profit': { title: 'page.profit.title', subtitle: 'page.profit.sub', docTitle: 'profit.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/orders': { title: 'page.orders.title', subtitle: 'page.orders.sub', docTitle: 'orders.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/opportunities': { title: 'page.opportunities.title', subtitle: 'page.opportunities.sub', docTitle: 'opps.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/missed-opportunities': { title: 'page.missed.title', subtitle: 'page.missed.sub', docTitle: 'missed.docTitle', link: { href: '/opportunities', label: 'nav.opportunities' } },
    '/order-audit': { title: 'page.orderAudit.title', subtitle: 'page.orderAudit.sub', docTitle: 'audit.docTitle', link: { href: '/orders', label: 'nav.orders' }, status: 'status.idle' },
    '/request-logs': { title: 'page.requestLogs.title', subtitle: 'page.requestLogs.sub', docTitle: 'logs.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/providers': { title: 'page.providers.title', subtitle: 'page.providers.sub', docTitle: 'providers.docTitle', link: { href: '/dashboard', label: 'nav.overview' } },
    '/provider-edit': { title: 'page.providerEdit.title', subtitle: 'page.providerEdit.sub', docTitle: 'providerEdit.docTitle', link: { href: '/providers', label: 'nav.providers' }, nav: '/providers' },
    '/withdrawals': { title: 'withdrawals.title', subtitle: 'withdrawals.subtitle', docTitle: 'withdrawals.docTitle', status: 'status.loading' },
    '/jobs': { title: 'jobs.title', subtitle: 'jobs.subtitle', docTitle: 'jobs.title' },
    '/cash': { title: 'ops.cash', subtitle: 'cash.subtitle', docTitle: 'ops.cash' },
    '/account-policy': { title: 'policy.title', subtitle: 'policy.subtitle', docTitle: 'policy.title' },
    '/kyc': { title: 'kyc.title', subtitle: 'kyc.subtitle', docTitle: 'kyc.title' },
    '/referrals': { title: 'referrals.title', subtitle: 'referrals.subtitle', docTitle: 'referrals.title' },
    '/customers': { title: 'customers.title', subtitle: 'customers.subtitle', docTitle: 'customers.title' },
    '/settings': { title: 'security.title', subtitle: 'security.description', docTitle: 'security.title' },
    '/admins': { title: 'page.admins.title', subtitle: 'page.admins.sub', docTitle: 'admins.docTitle', status: 'status.loading' },
};

/** Resolve the root URL to this panel's home page. */
export function normalizePath(pathname: string): string {
    const path = (pathname || '/').replace(/\/+$/, '') || '/';
    return path === '/' ? HOME_PATH : path;
}

export function pageFor(path: string): PageMeta {
    return PAGES[path] || PAGES[HOME_PATH];
}


for (const name of ['bank-accounts','deposits','payments','ledger','auctions','p2p']) {
    PAGES[`/${name}`] = {title: `ops.${name}`, subtitle: '', docTitle: `ops.${name}`};
}
