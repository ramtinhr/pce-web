import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';

import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { confirmDialog, DataTable, Panel, Notice } from '../../shared/ui';

type Sale = {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  id_suffix: string;
  status: string;
  asset: string;
  amount: number;
  rate: string;
  net: string;
  gross: string;
  fee: string;
  created_at: string;
  verified_at: string;
  expires_at: string;
  settled_at: string;
  receipt: string;
  address: string;
  site_id: string;
  suggested_site?: string;
  reviewed_by: string;
  settled_by: string;
  latitude: number;
  longitude: number;
};
type Site = { id: string; address: string };
const digits = (v: string) =>
  v
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace('٫', '.');
const display = (n: number, asset: string) => n.toLocaleString('en-US') + ' ' + asset;
export function Sales() {
  const { t, format } = useI18n();
  const c = (k: string) => t('cash.' + k);

  const cache = useQueryClient();
  const [offset, setOffset] = useState(0);
  const [selected, select] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const queue = useLiveQuery({
    queryKey: ['cash-sales', offset],
    refetchInterval: selected ? 4000 : 15000,
    queryFn: ({ signal }) =>
      request<{ sales: Sale[]; sites: Site[] }>('/cash/sales', { params: { offset }, signal }),
  });
  const sale = queue.data?.sales.find((s) => s.id === selected);
  const sites = queue.data?.sites ?? [];
  const expired = (s: Sale) => s.status === 'quoted' && Date.parse(s.expires_at) <= Date.now();
  const verified = !!sale?.verified_at && Date.parse(sale.verified_at) + 300000 > Date.now();
  const name = (s: Sale) => s.first_name + ' ' + s.last_name;
  const status = (s: Sale) => (
    <span
      className={
        'customer-status ' +
        (expired(s) ? 'closed' : s.status === 'settled' ? 'active' : s.status === 'quoted' ? 'pending' : '')
      }
    >
      {c(expired(s) ? 'expired' : s.status)}
    </span>
  );
  function open(id: string) {
    select(id);
    setMessage('');
    setError('');
  }
  async function act(action: 'quote' | 'reject', event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (!sale || busy) return;
    const data = event ? new FormData(event.currentTarget) : new FormData();
    const field = (k: string) => String(data.get(k) ?? '').trim();
    const site = sites.find((s) => s.id === field('site_id'));
    const rate = digits(field('rate'));
    const body =
      action === 'quote'
        ? { action, rate, site_id: site?.id, identity_checked: data.has('identity') }
        : { action };
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (
        !(await confirmDialog({
          title: c(action),
          confirmLabel: c(action),
          tone: action === 'quote' ? 'default' : 'danger',
          message: (
            <>
              <p>
                {name(sale)} · <bdi>{display(sale.amount, 'USD')}</bdi> · {site?.address || sale.address}
              </p>
              {action === 'quote' && (
                <p>
                  {c('rate')} ·{' '}
                  <bdi>
                    {rate} {sale.asset}
                  </bdi>
                </p>
              )}
            </>
          ),
        }))
      )
        return;
      await request('/cash/sales/' + sale.id + '/review', {
        method: 'POST',
        body,
        headers: { 'x-marketbot-intent': 'cash' },
      });
      setMessage(c('saleSaved'));
      await cache.invalidateQueries({ queryKey: ['cash'] });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      await queue.refetch();
      setBusy(false);
    }
  }
  const check = (key: string, label: string) => (
    <label className="cash-check">
      <input name={key} type="checkbox" required />
      {c(label)}
    </label>
  );
  const refresh = (
    <button className="btn" disabled={busy || queue.isFetching} onClick={() => void queue.refetch()}>
      ↻ {c('refresh')}
    </button>
  );
  return (
    <>
      {message && <Notice tone="green">{message}</Notice>}
      {error && <Notice tone="red">{error}</Notice>}
      {!sale ? (
        <Panel title={c('sales')} hint={c('manual')} actions={refresh}>
          <DataTable
            rows={queue.data?.sales}
            rowKey={(s) => s.id}
            loading={t('customers.loading')}
            empty={{ text: c('emptySales') }}
            columns={[
              {
                key: 'seller',
                header: c('seller'),
                cell: (s) => (
                  <div>
                    {name(s)}
                    <small>{format.dateTime(s.created_at)}</small>
                  </div>
                ),
              },
              { key: 'cash', header: c('amount'), cell: (s) => <bdi>{display(s.amount, 'USD')}</bdi> },
              {
                key: 'wallet',
                header: c('wallet'),
                cell: (s) => (
                  <bdi>
                    {s.net} {s.asset}
                  </bdi>
                ),
              },
              { key: 'site', header: c('depositSite'), cell: (s) => s.address ?? '—' },
              { key: 'status', header: c('status'), cell: status },
              {
                key: 'action',
                header: '',
                cell: (s) => (
                  <button className="btn" onClick={() => open(s.id)}>
                    {c('review')}
                  </button>
                ),
              },
            ]}
          />
          <div className="customer-pagination">
            <button className="btn" disabled={!offset} onClick={() => setOffset(offset - 50)}>
              {t('customers.previous')}
            </button>
            <button
              className="btn"
              disabled={queue.data?.sales.length !== 50}
              onClick={() => setOffset(offset + 50)}
            >
              {t('customers.next')}
            </button>
          </div>
        </Panel>
      ) : (
        <div className="cash-grid" key={sale.id + sale.status}>
          <Panel
            title={display(sale.amount, 'USD')}
            hint={status(sale)}
            actions={
              <button className="btn" disabled={busy} onClick={() => open('')}>
                {c('saleBack')}
              </button>
            }
          >
            <div className="customer-form">
              <div className="cash-line">
                <strong>
                  {name(sale)} · <bdi>•••• {sale.id_suffix}</bdi>
                </strong>
                <Link target="_blank" rel="noopener" className="btn" to={'/customers?id=' + sale.user_id}>
                  {c('seller')} ↗
                </Link>
              </div>
              <div>
                {c('order')}
                <small>{sale.id}</small>
              </div>
              <div>
                {c('location')} ·{' '}
                <bdi>
                  {sale.latitude}, {sale.longitude}
                </bdi>
              </div>
              <div>
                {c('wallet')} · <bdi>{sale.asset}</bdi>
              </div>
              {sale.address && (
                <strong>
                  {c('depositSite')} · {sale.address}
                </strong>
              )}
              {sale.rate && (
                <>
                  {(['rate', 'gross', 'fee', 'net'] as const).map((k) => (
                    <div key={k} className="cash-line">
                      {c(k)}
                      <bdi className={k === 'net' ? 'cash-good' : ''}>
                        {sale[k]} {sale.asset}
                      </bdi>
                    </div>
                  ))}
                  <div>
                    {c('operator')} · {sale.reviewed_by}
                  </div>
                  {sale.settled_at ? (
                    <div>
                      {c('receiptAdmin')} · {sale.settled_by} · {format.dateTime(sale.settled_at)}
                      <small>{sale.receipt}</small>
                    </div>
                  ) : (
                    <div>
                      {c('expires')} · {format.dateTime(sale.expires_at)}
                    </div>
                  )}
                </>
              )}
            </div>
          </Panel>
          {sale.status === 'pending' && (
            <Panel title={c('quote')}>
              <form className="customer-form" onSubmit={(e) => void act('quote', e)}>
                <span>{c('saleTerms')}</span>
                <label>
                  {c('depositSite')}
                  <select name="site_id" required defaultValue={sale.suggested_site || ''}>
                    <option value="">—</option>
                    {sites.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.address}
                        {s.id === sale.suggested_site ? ' · ' + c('suggested') : ''}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  {c('rate')} · {sale.asset}
                  <input
                    name="rate"
                    inputMode="decimal"
                    dir="ltr"
                    required
                    readOnly={sale.asset === 'USD'}
                    defaultValue={sale.asset === 'USD' ? '1' : ''}
                  />
                </label>
                {check('identity', 'sellerCheck')}
                <div className="customer-actions">
                  <button className="btn primary" disabled={busy || !sites.length}>
                    {c('quote')}
                  </button>
                  <button className="btn" type="button" disabled={busy} onClick={() => void act('reject')}>
                    {c('reject')}
                  </button>
                </div>
              </form>
            </Panel>
          )}
          {sale.status === 'quoted' && (
            <Panel title={t('wh.receipts')} actions={refresh}>
              <div className="customer-form">
                <strong>{t('wh.quoteHelp')}</strong>
                <span>{c(expired(sale) ? 'expired' : verified ? 'verified' : 'waiting')}</span>
                <button
                  type="button"
                  className="btn"
                  disabled={busy || (verified && !expired(sale))}
                  onClick={() => void act('reject')}
                >
                  {c('reject')}
                </button>
              </div>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
