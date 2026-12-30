import { expect, test, vi } from 'vitest';

vi.mock('../shared/ui', () => ({ Icon: () => null }));

test('one sidebar exposes trading and backoffice pages with a single home and admin link', async () => {
    const { NAV, normalizePath, PAGES } = await import('./layout/nav');
    const paths = NAV.flatMap(group => group.items.map(item => item.href));

    expect(paths).toHaveLength(new Set(paths).size);
    expect(paths).toEqual(expect.arrayContaining([
        '/dashboard', '/market', '/providers', '/customers', '/referrals', '/bank-accounts',
        '/withdrawals', '/cash', '/deposits', '/payments', '/ledger', '/auctions', '/p2p', '/admins',
    ]));
    expect(paths.every(path => path in PAGES)).toBe(true);
    expect(normalizePath('/')).toBe('/dashboard');
});
