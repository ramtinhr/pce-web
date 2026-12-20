import { AxiosHeaders } from 'axios';
import { expect, test, vi } from 'vitest';
import { http, request } from './client';

test('backoffice mutations carry CSRF intent without replacing financial intent values', async () => {
    const send = vi.spyOn(http, 'request').mockResolvedValue({
        status: 200, statusText: 'OK', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
    });
    try {
        await request('/admins', { method: 'POST', body: { username: 'operator' } });
        expect(send.mock.calls[0][0].headers?.['x-marketbot-intent']).toBe('backoffice-operation');
        await request('/users/one', { method: 'DELETE' });
        expect(send.mock.calls[1][0].headers?.['x-marketbot-intent']).toBe('backoffice-operation');
        await request('/users/one/wallets/IRT/credit', {
            method: 'POST', headers: { 'x-marketbot-intent': 'wallet-operation' },
        });
        expect(send.mock.calls[2][0].headers?.['x-marketbot-intent']).toBe('wallet-operation');
        await request('/admins');
        expect(send.mock.calls[3][0].headers?.['x-marketbot-intent']).toBeUndefined();
    } finally {
        send.mockRestore();
    }
});
