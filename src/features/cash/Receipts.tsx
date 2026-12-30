import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useCurrentAdmin } from '../auth/store';
import { useI18n } from '../../i18n';
import { apiUrl, request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { confirmDialog, DataTable, Panel, Notice } from '../../shared/ui';

type Site = { id: string; address: string; available: number };
type Sale = {
  id: string;
  site_id: string;
  amount: number;
  asset: string;
  net: string;
  first_name: string;
  last_name: string;
  id_suffix: string;
  verified_at: string | null;
  expires_at: string;
};
type Receipt = {
  id: string;
  serial: number;
  site_id: string;
  reference: string;
  amount: number;
  address: string;
  keeper: string;
  status: string;
  created_at: string;
  reviewer: string | null;
  reviewed_at: string | null;
  reason: string | null;
  has_document: boolean;
  sale_id: string | null;
  net: string | null;
  asset: string | null;
  quoted_by: string | null;
  verified_at: string | null;
  expires_at: string;
  sale_status: string;
};
type Register = { receipts: Receipt[]; sites: Site[]; sales: Sale[]; has_more: boolean };
const serial = (r: Receipt) => 'WH-' + r.serial;
const usd = (n: number) => n.toLocaleString('en-US') + ' USD';
const current = (r: Sale | Receipt) =>
  !!r.verified_at && Date.parse(r.verified_at) + 300000 > Date.now() && Date.parse(r.expires_at) > Date.now();
const digits = (v: string) =>
  v
    .trim()
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
function asData(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
export function Receipts() {
  const { t, format } = useI18n();
  const w = (key: string) => t('wh.' + key);
  const c = (key: string) => t('cash.' + key);
  const account = useCurrentAdmin()!;
  const keeper = account.roles.includes('warehouse_keeper');
  const cache = useQueryClient();
  const [offset, page] = useState(0);
  const [search, find] = useState('');
  const [status, filter] = useState('');
  const [warehouse, scope] = useState('');
  const [selected, select] = useState('');
  const [creating, create] = useState(false);
  const [kind, setKind] = useState('');
  const [site, choose] = useState('');
  const [quote, link] = useState('');
  const [proof, setProof] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [reason, setReason] = useState('');
  const [checked, check] = useState(false);
  const [busy, lock] = useState(false);
  const [error, fail] = useState('');
  const [saved, notice] = useState('');
  const query = useLiveQuery({
    queryKey: ['warehouse-receipts', account.id, offset, search, status, warehouse],
    refetchInterval: creating || selected ? 5000 : 15000,
    queryFn: ({ signal }) =>
      request<Register>('/cash/receipts', { params: { offset, search, status, site_id: warehouse }, signal }),
  });
  const data = query.data;
  const r = data?.receipts.find((item) => item.id === selected);
  const keeperSites = data?.sites.filter((site) => account.keeper_site_ids.includes(site.id)) ?? [];
  const canReview = r && (account.roles.includes('admin') || account.manager_site_ids.includes(r.site_id));
  const sale = data?.sales.find((item) => item.id === quote && item.site_id === site);
  const blocked = r && (r.keeper === account.username || r.quoted_by === account.username);
  const closed = r?.sale_id && (r.sale_status !== 'quoted' || Date.parse(r.expires_at) <= Date.now());
  const image = r && r.has_document ? apiUrl('/cash/receipts/' + r.id + '/document') : '';
  function reset(id = '') {
    select(id);
    create(false);
    setLoaded(false);
    setReason('');
    check(false);
    setProof('');
    setKind('');
    link('');
    choose('');
    fail('');
    notice('');
  }
  async function write(path: string, body: unknown, summary: string, title: string) {
    if (busy) return;
    lock(true);
    fail('');
    notice('');
    try {
      if (
        !(await confirmDialog({
          title,
          message: summary,
          confirmLabel: title,
          tone: path ? 'danger' : 'default',
        }))
      )
        return;
      const result = await request<{ serial?: number; status: string }>('/cash/receipts' + path, {
        method: 'POST',
        headers: { 'x-marketbot-intent': 'cash' },
        body,
      });
      reset();
      page(0);
      filter('');
      scope('');
      find('');
      notice([result.serial ? 'WH-' + result.serial : r && serial(r), w(result.status)].join(' · '));
      await Promise.all(
        ['cash', 'cash-sales', 'warehouse-receipts'].map((k) => cache.invalidateQueries({ queryKey: [k] })),
      );
    } catch (e) {
      fail((e as Error).message);
      void query.refetch();
    } finally {
      lock(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const values = new FormData(e.currentTarget);
    const amount = Number(digits(String(values.get('amount'))));
    const reference = String(values.get('reference')).trim();
    if (
      !kind ||
      !site ||
      !proof ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      amount > 2147483647 ||
      !reference
    ) {
      fail(c('count') + ' · ' + w('receiptRef'));
      return;
    }
    if (kind === 'sale' && (!sale || !current(sale) || sale.amount !== amount)) {
      fail(sale && sale.amount !== amount ? c('count') + ' · ' + usd(sale.amount) : w('wait'));
      return;
    }
    void write(
      '',
      {
        site_id: site,
        reference,
        amount,
        cash_checked: values.has('cash'),
        document: proof.split(',')[1],
        ...(kind === 'sale'
          ? {
              sale_id: sale!.id,
              identity_checked: values.has('identity'),
              national_id: digits(String(values.get('national'))),
            }
          : {}),
      },
      [usd(amount), data?.sites.find((s) => s.id === site)?.address, reference, w(kind)].join(' · '),
      w('submit'),
    );
  }
  const badge = (item: Receipt) => (
    <span
      className={
        'customer-status ' +
        (item.status === 'approved' ? 'active' : item.status === 'rejected' ? 'closed' : 'pending')
      }
    >
      {w(item.status)}
    </span>
  );
  const back = (
    <button type="button" className="btn" disabled={busy} onClick={() => reset()}>
      {w('history')}
    </button>
  );
  const refresh = (
    <button className="btn" disabled={busy || query.isFetching} onClick={() => void query.refetch()}>
      ↻ {c('refresh')}
    </button>
  );
  const title = r?.sale_id ? w('approveSale') : w('approve');
  function decide(action: 'approve' | 'reject') {
    if (!r) return;
    void write(
      '/' + r.id + '/decision',
      { action, document_checked: checked, reason: reason.trim() },
      [
        serial(r),
        r.address,
        usd(r.amount),
        r.reference,
        r.sale_id ? r.net + ' ' + r.asset : '',
        action === 'reject' ? reason : '',
      ]
        .filter(Boolean)
        .join(' · '),
      action === 'approve' ? title : w('reject'),
    );
  }
  const sheet = r && (
    <article className="wh-sheet">
      <div className="wh-heading">
        <strong dir="ltr">{serial(r)}</strong>
        {badge(r)}
      </div>
      <div className="wh-value">
        <small>{w(r.sale_id ? 'sale' : 'external')}</small>
        <strong dir="ltr">{usd(r.amount)}</strong>
      </div>
      <dl>
        {[
          [c('depositSite'), r.address],
          [w('receiptRef'), r.reference],
          [w('keeper'), r.keeper],
          [t('kyc.submitted'), format.dateTime(r.created_at)],
          ...(r.sale_id
            ? [
                [c('order'), r.sale_id],
                [c('net'), r.net + ' ' + r.asset],
              ]
            : []),
          ...(r.reviewer
            ? [
                [w('reviewer'), r.reviewer],
                [w('reviewTime'), format.dateTime(r.reviewed_at!)],
              ]
            : []),
          ...(r.reason ? [[w('reason'), r.reason]] : []),
        ].map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>
              <bdi>{value}</bdi>
            </dd>
          </div>
        ))}
      </dl>
      {r.status === 'pending' && <small>{w('noStock')}</small>}
    </article>
  );
  return (
    <>
      {error && <Notice tone="red">{error}</Notice>}
      {saved && <Notice tone="green">{saved}</Notice>}
      {creating ? (
        <div className="cash-grid">
          <Panel title={w('issue')} actions={back}>
            <form className="customer-form" autoComplete="off" onSubmit={submit}>
              <small>{w('saleHelp')}</small>
              <label>
                {w('type')}
                <select
                  required
                  value={kind}
                  onChange={(e) => {
                    setKind(e.target.value);
                    link('');
                  }}
                >
                  <option value="">—</option>
                  {['sale', 'external'].map((k) => (
                    <option key={k} value={k}>
                      {w(k)}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {c('depositSite')}
                <select
                  required
                  value={site}
                  onChange={(e) => {
                    choose(e.target.value);
                    link('');
                  }}
                >
                  <option value="">—</option>
                  {keeperSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.address}
                    </option>
                  ))}
                </select>
              </label>
              {kind === 'sale' && (
                <label>
                  {c('seller')}
                  <select required value={quote} onChange={(e) => link(e.target.value)}>
                    <option value="">—</option>
                    {data?.sales
                      .filter((s) => s.site_id === site)
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.first_name} {s.last_name} · {s.id_suffix} · {usd(s.amount)} · {s.id.slice(0, 8)}
                        </option>
                      ))}
                  </select>
                </label>
              )}
              <div className="wh-fields" key={kind + site + quote}>
                {kind === 'sale' && sale && (
                  <>
                    <strong>
                      {c('net')} ·{' '}
                      <bdi>
                        {sale.net} {sale.asset}
                      </bdi>
                    </strong>
                    {current(sale) ? (
                      <span className="cash-good">{c('verified')}</span>
                    ) : (
                      <span>{w('wait')}</span>
                    )}
                    <label>
                      {c('saleNational')}
                      <input name="national" required inputMode="numeric" dir="ltr" />
                    </label>
                    <label className="cash-check">
                      <input name="identity" required type="checkbox" />
                      {c('saleID')}
                    </label>
                  </>
                )}
                <div className="customer-field-grid">
                  <label>
                    {c('count')}
                    <input
                      name="amount"
                      required
                      inputMode="numeric"
                      pattern="[0-9۰-۹٠-٩]+"
                      maxLength={10}
                      dir="ltr"
                    />
                  </label>
                  <label>
                    {w('receiptRef')}
                    <input name="reference" required maxLength={250} />
                  </label>
                </div>
                <label className="cash-check">
                  <input name="cash" type="checkbox" required />
                  {c('cashCheck')}
                </label>
              </div>
              <label>
                {w('proof')}
                <input
                  type="file"
                  accept="image/png,image/jpeg"
                  required
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    setProof('');
                    fail('');
                    if (!file) return;
                    if (file.size > 3145728 || !['image/png', 'image/jpeg'].includes(file.type)) {
                      fail(w('proofHelp'));
                      e.target.value = '';
                      return;
                    }
                    const input = e.target;
                    try {
                      const source = await asData(file);
                      if (input.files?.[0] === file) setProof(source);
                    } catch {
                      fail(w('retry'));
                    }
                  }}
                />
              </label>
              <small>{w('proofHelp')}</small>
              <button
                className="btn primary"
                disabled={busy || !proof || !site || !kind || (kind === 'sale' && (!sale || !current(sale)))}
              >
                {w('submit')}
              </button>
            </form>
          </Panel>
          <Panel title={w('proof')}>
            <div className="customer-form">
              {proof ? (
                <img className="wh-image" src={proof} alt={w('proof')} />
              ) : (
                <div className="wh-placeholder">{w('proofHelp')}</div>
              )}
              <strong>{w('noStock')}</strong>
            </div>
          </Panel>
        </div>
      ) : r ? (
        <div className="cash-grid">
          <Panel title={w('receipts')} actions={back}>
            {sheet}
            <div className="customer-form">
              <button className="btn" onClick={() => window.print()}>
                {w('print')}
              </button>
              {canReview && r.status === 'pending' && (
                <>
                  {blocked ? (
                    <strong>{w('independent')}</strong>
                  ) : (
                    <>
                      {r.sale_id && (closed || !current(r)) && (
                        <strong>{w(closed ? 'closed' : 'wait')}</strong>
                      )}
                      <label className="cash-check">
                        <input
                          type="checkbox"
                          disabled={!loaded}
                          checked={checked}
                          onChange={(e) => check(e.target.checked)}
                        />
                        {w('verified')}
                      </label>
                      <button
                        className="btn primary"
                        disabled={busy || !loaded || !checked || !!closed || (!!r.sale_id && !current(r))}
                        onClick={() => decide('approve')}
                      >
                        {title}
                      </button>
                      <label>
                        {w('reason')}
                        <input value={reason} maxLength={250} onChange={(e) => setReason(e.target.value)} />
                      </label>
                      <button
                        className="btn"
                        disabled={busy || !reason.trim()}
                        onClick={() => decide('reject')}
                      >
                        {w('reject')}
                      </button>
                    </>
                  )}
                </>
              )}
            </div>
          </Panel>
          {image && (
            <Panel
              title={w('proof')}
              actions={
                <a href={image} className="btn" rel="noopener noreferrer" target="_blank">
                  {w('view')} ↗
                </a>
              }
            >
              <div className="customer-form">
                <img
                  className="wh-image"
                  src={image}
                  alt={w('proof')}
                  onLoad={() => setLoaded(true)}
                  onError={() => {
                    setLoaded(false);
                    fail(w('retry'));
                  }}
                />
              </div>
            </Panel>
          )}
          {createPortal(
            <div className="wh-print">
              <h1>{w('receipts')}</h1>
              {sheet}
            </div>,
            document.body,
          )}
        </div>
      ) : (
        <Panel
          title={w('receipts')}
          actions={
            <div className="customer-actions">
              {refresh}
              {keeper && (
                <button
                  className="btn primary"
                  onClick={() => {
                    reset();
                    create(true);
                    choose(
                      keeperSites.length === 1
                        ? keeperSites[0].id
                        : account.keeper_site_ids.includes(warehouse)
                          ? warehouse
                          : '',
                    );
                  }}
                >
                  + {w('issue')}
                </button>
              )}
            </div>
          }
        >
          <div className="customer-toolbar">
            <label className="customer-search">
              {w('search')}
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  find(e.target.value);
                  page(0);
                }}
              />
            </label>
            <label>
              {c('depositSite')}
              <select
                value={warehouse}
                onChange={(e) => {
                  scope(e.target.value);
                  page(0);
                }}
              >
                <option value="">{w('allSites')}</option>
                {data?.sites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.address} · {usd(s.available)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {c('status')}
              <select
                value={status}
                onChange={(e) => {
                  filter(e.target.value);
                  page(0);
                }}
              >
                <option value="">{w('all')}</option>
                {['pending', 'approved', 'rejected', 'legacy'].map((k) => (
                  <option value={k} key={k}>
                    {w(k)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <DataTable
            rows={data?.receipts}
            rowKey={(item) => item.id}
            loading={t('customers.loading')}
            empty={{ text: w('empty') }}
            columns={[
              {
                key: 'serial',
                header: w('serial'),
                cell: (item) => (
                  <div>
                    <bdi>{serial(item)}</bdi>
                    <small>{format.dateTime(item.created_at)}</small>
                  </div>
                ),
              },
              {
                key: 'site',
                header: c('depositSite'),
                cell: (item) => (
                  <div>
                    {item.address}
                    <small>{w(item.sale_id ? 'sale' : 'external')}</small>
                  </div>
                ),
              },
              { key: 'amount', header: c('amount'), cell: (item) => <bdi>{usd(item.amount)}</bdi> },
              { key: 'keeper', header: w('keeper'), cell: (item) => item.keeper },
              { key: 'status', header: c('status'), cell: badge },
              {
                key: 'review',
                header: '',
                cell: (item) => (
                  <button className="btn" onClick={() => reset(item.id)}>
                    {c('review')}
                  </button>
                ),
              },
            ]}
          />
          <div className="customer-pagination">
            <button className="btn" disabled={!offset} onClick={() => page(offset - 50)}>
              {t('customers.previous')}
            </button>
            <button className="btn" disabled={!data?.has_more} onClick={() => page(offset + 50)}>
              {t('customers.next')}
            </button>
          </div>
        </Panel>
      )}
    </>
  );
}
