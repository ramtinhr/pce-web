import { Receipts } from './Receipts';
import { Sales } from './Sales';
import { useState, useEffect, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { apiUrl, request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { confirmDialog, DataTable, Notice, Panel } from '../../shared/ui';
import { useCurrentAdmin } from '../auth/store';
import '../customers/customers.css';
import './cash.css';

type Site = { id: string; address: string; available: number; latitude: number; longitude: number };
type Pickup = {
  id: string;
  site_id: string;
  address: string;
  buyer_verified: string | null;
  receiver_verified: string | null;
  released_at: string | null;
};
type Order = {
  id: string;
  buyer: string;
  receiver: string | null;
  phone_suffix?: string;
  first_name: string;
  last_name: string;
  id_suffix: string;
  amount: number;
  status: string;
  created_at: string;
  decided_by: string;
  latitude: number;
  longitude: number;
  payment_reference: string;
  plan?: { site_id: string; address: string };
  pickups: Pickup[];
};
const usd = (n: number) => '$' + n.toLocaleString('en-US');

export default function CashPage() {
  const { t, format } = useI18n();
  const c = (key: string) => t('cash.' + key);
  const admin = useCurrentAdmin();
  const limited = !admin?.roles.includes('admin');
  const [offset, setOffset] = useState(0);
  const [selected, select] = useState('');
  const [tab, setTab] = useState('orders');
  const [target, setTarget] = useState('');
  const [returnTo, setReturnTo] = useState('');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const queue = useLiveQuery({
    queryKey: ['cash', offset],
    enabled: !limited,
    refetchInterval: selected ? 5000 : 20000,
    queryFn: ({ signal }) =>
      request<{ orders: Order[]; sites: Site[] }>('/cash/orders', { params: { offset }, signal }),
  });
  const sites = queue.data?.sites ?? [];
  const order = queue.data?.orders.find((row) => row.id === selected);
  const pickup = order?.pickups[0];
  const site = sites.find((row) => row.id === target);
  const from = sites.find((row) => row.id === source);
  const short = order ? Math.max(0, order.amount - (site?.available ?? 0)) : 0;
  const fresh = (at?: string | null) => !!at && Date.parse(at) + 300000 > Date.now();
  const sameAdmin = admin?.username === order?.decided_by;
  const [card, setCard] = useState('');
  const [viewed, setViewed] = useState('');
  const guest = order?.receiver === null;
  const ready =
    fresh(pickup?.buyer_verified) &&
    (guest || order?.buyer === order?.receiver || fresh(pickup?.receiver_verified));

  function open(view: string, row?: Order, destination = '') {
    setCard('');
    setViewed('');
    setTab(view);
    if (view === 'orders') setReturnTo('');
    select(row?.id ?? '');
    setTarget(destination || row?.plan?.site_id || '');
    setSource('');
    setError('');
    setSaved('');
  }

  async function submit(action: string, event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (busy) return;
    const data = event ? new FormData(event.currentTarget) : new FormData();
    const value = (name: string) => String(data.get(name) ?? '').trim();
    const amount = Number(value('amount'));
    let path = '';
    let body: Record<string, unknown> = {};
    let summary = '';
    if (action === 'add') {
      path = 'sites';
      body = {
        address: value('address'),
        latitude: Number(value('latitude')),
        longitude: Number(value('longitude')),
      };
      summary = [body.address, body.latitude, body.longitude].join(' · ');
    } else if (action === 'transfer') {
      path = 'transfers';
      body = {
        amount,
        reference: value('reference'),
        from_site_id: source,
        to_site_id: target,
      };
      summary = [
        usd(amount),
        from && c('from') + ' ' + from.address,
        c('to') + ' ' + site?.address,
        body.reference,
      ]
        .filter(Boolean)
        .join(' · ');
    } else if (order) {
      summary = [
        usd(order.amount),
        order.first_name,
        order.last_name,
        pickup?.address || site?.address,
        value('payment'),
      ]
        .filter(Boolean)
        .join(' · ');
      if (action === 'release' && pickup) {
        path = 'pickups/' + pickup.id + '/release';
        body = {
          site_id: pickup.site_id,
          ...(guest
            ? {
                guest_code: value('guestCode')
                  .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
                  .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)),
              }
            : {}),
          national_id: value('national')
            .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
            .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632)),
          identity_checked: data.has('identity'),
        };
      } else {
        path = 'orders/' + order.id + '/decision';
        body =
          action === 'approve'
            ? {
                action,
                site_id: target,
                payment_reference: value('payment'),
                identity_checked: data.has('identity'),
                card_checked: data.has('card'),
                payment_checked: data.has('paid'),
              }
            : { action };
      }
    } else return;
    setBusy(true);
    setError('');
    setSaved('');
    try {
      if (
        !(await confirmDialog({
          title: c(action),
          message: summary,
          confirmLabel: c(action),
          tone: ['release', 'cancel', 'reject'].includes(action) ? 'danger' : 'default',
        }))
      )
        return;
      await request('/cash/' + path, {
        method: 'POST',
        headers: { 'x-marketbot-intent': 'cash' },
        body,
      });
      const previous = queue.data?.orders.find((r) => r.id === returnTo);
      if (previous && action !== 'add') open('orders', previous, target);
      else open(order ? 'orders' : 'sites');
      setSaved(action === 'release' ? 'releaseDone' : 'saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      await queue.refetch();
      setBusy(false);
    }
  }

  const choose = (origin: boolean, title: string) => (
    <label>
      {c(title)}
      <select
        required
        value={origin ? source : target}
        onChange={(e) => (origin ? setSource : setTarget)(e.target.value)}
      >
        <option value="">—</option>
        {sites.map((s) => (
          <option key={s.id} value={s.id} disabled={origin ? s.id === target : s.id === source}>
            {s.address} · {usd(s.available)}
          </option>
        ))}
      </select>
    </label>
  );
  const check = (name: string, label = name) => (
    <label className="cash-check">
      <input type="checkbox" name={name} required />
      {c(label)}
    </label>
  );
  const status = (row: Order) => (
    <span className={'customer-status ' + (row.status === 'approved' ? 'active' : row.status)}>
      {c(row.status)}
    </span>
  );
  const verification = (role: string, at: string | null) => (
    <div className="cash-line">
      {c(role)}
      <strong className={fresh(at) ? 'cash-good' : ''}>
        {c(!at ? 'waiting' : fresh(at) ? 'verified' : 'expired')}
      </strong>
    </div>
  );
  if (limited)
    return (
      <div className="customers-workspace cash-page">
        <Receipts />
      </div>
    );
  const inventory = ['sites', 'transfer', 'add'].includes(tab);
  return (
    <div className="customers-workspace cash-page">
      <div className="customer-tabs">
        {['orders', 'sales', 'receipts', 'sites'].map((key) => (
          <button
            key={key}
            className={(inventory ? 'sites' : tab) === key ? 'active' : ''}
            disabled={busy}
            onClick={() => open(key)}
          >
            {key === 'receipts' ? t('wh.receipts') : c(key)}
          </button>
        ))}
        {tab !== 'sales' && tab !== 'receipts' && (
          <button disabled={busy || queue.isFetching} onClick={() => void queue.refetch()}>
            ↻ {c('refresh')}
          </button>
        )}
      </div>
      {saved && <Notice tone="green">{c(saved)}</Notice>}
      {error && <Notice tone="red">{error}</Notice>}
      {tab === 'receipts' ? (
        <Receipts />
      ) : tab === 'sales' ? (
        <Sales />
      ) : inventory ? (
        <div className="cash-grid">
          <Panel
            title={c('sites')}
            count={sites.length}
            hint={c('available') + ' · ' + usd(sites.reduce((sum, s) => sum + s.available, 0))}
          >
            <div className="customer-form">
              {!sites.length && <span>{c('none')}</span>}
              {sites.map((s) => (
                <div className="cash-line" key={s.id}>
                  <div>
                    <strong>{s.address}</strong>
                    <small dir="ltr">
                      {s.latitude}, {s.longitude}
                    </small>
                  </div>
                  <bdi>{usd(s.available)}</bdi>
                  <button className="btn" disabled={busy} onClick={() => open('receipts')}>
                    {t('wh.receipts')}
                  </button>
                </div>
              ))}
            </div>
          </Panel>
          <Panel title={c('manual')}>
            <div className="customer-tabs">
              {['add', 'transfer'].map((key) => (
                <button
                  key={key}
                  disabled={busy || (key === 'transfer' && sites.length < 2)}
                  className={(tab === 'sites' ? 'add' : tab) === key ? 'active' : ''}
                  onClick={() => open(key, undefined, target)}
                >
                  {c(key)}
                </button>
              ))}
            </div>
            {tab === 'add' || tab === 'sites' ? (
              <form key={tab} className="customer-form" onSubmit={(e) => void submit('add', e)}>
                <label>
                  {c('address')}
                  <input name="address" required maxLength={250} />
                </label>
                <div className="customer-field-grid">
                  {['latitude', 'longitude'].map((key, i) => (
                    <label key={key}>
                      {c(key)}
                      <input
                        required
                        name={key}
                        type="number"
                        step="any"
                        min={i ? -180 : -90}
                        max={i ? 180 : 90}
                        dir="ltr"
                      />
                    </label>
                  ))}
                </div>
                <button className="btn primary" disabled={busy}>
                  {c('add')}
                </button>
              </form>
            ) : (
              <form key={tab} className="customer-form" onSubmit={(e) => void submit(tab, e)}>
                {tab === 'transfer' && (
                  <>
                    <span>{c('movement')}</span>
                    {choose(true, 'from')}
                  </>
                )}
                {choose(false, 'to')}
                <label>
                  {c('amount')}
                  <input
                    type="number"
                    dir="ltr"
                    name="amount"
                    min={1}
                    max={from?.available ?? 2147483647}
                    required
                  />
                </label>
                <label>
                  {c('reference')}
                  <input name="reference" required maxLength={250} />
                </label>
                <button className="btn primary" disabled={busy}>
                  {c(tab)}
                </button>
              </form>
            )}
          </Panel>
        </div>
      ) : !order ? (
        <Panel title={c('orders')} hint={c('manual')}>
          <DataTable
            rows={queue.data?.orders}
            rowKey={(row) => row.id}
            loading={t('customers.loading')}
            empty={{ text: c('empty') }}
            columns={[
              {
                key: 'time',
                header: c('order'),
                cell: (r) => (
                  <div>
                    {format.dateTime(r.created_at)}
                    <small>{r.id.slice(0, 8)}</small>
                  </div>
                ),
              },
              {
                key: 'name',
                header: c('receiver'),
                cell: (r) => (
                  <div>
                    {r.first_name} {r.last_name}
                    <small>{c(r.buyer === r.receiver ? 'self' : 'delegate')}</small>
                  </div>
                ),
              },
              { key: 'usd', header: c('amount'), cell: (r) => <bdi>{usd(r.amount)}</bdi> },
              {
                key: 'site',
                header: c('site'),
                cell: (r) =>
                  r.pickups[0]?.address ?? (r.plan ? c('suggested') + ' · ' + r.plan.address : '—'),
              },
              { key: 'status', header: c('status'), cell: status },
              {
                key: 'open',
                header: '',
                cell: (r) => (
                  <button className="btn" onClick={() => open('orders', r)}>
                    {c('review')}
                  </button>
                ),
              },
            ]}
          />
          <div className="customer-pagination">
            <button
              className="btn"
              disabled={!offset || queue.isFetching}
              onClick={() => setOffset(offset - 50)}
            >
              {t('customers.previous')}
            </button>
            <button
              className="btn"
              disabled={queue.data?.orders.length !== 50 || queue.isFetching}
              onClick={() => setOffset(offset + 50)}
            >
              {t('customers.next')}
            </button>
          </div>
        </Panel>
      ) : (
        <div className="cash-grid" key={order.id + order.status}>
          <Panel
            title={usd(order.amount)}
            hint={status(order)}
            actions={
              <button className="btn" disabled={busy} onClick={() => open('orders')}>
                {c('back')}
              </button>
            }
          >
            <div className="customer-form">
              <strong>
                {order.first_name} {order.last_name} · <bdi>•••• {order.id_suffix}</bdi>
              </strong>
              <div className="customer-actions">
                <Link className="btn" target="_blank" rel="noopener" to={'/customers?id=' + order.buyer}>
                  {c('buyer')} ↗
                </Link>
                {order.receiver && order.receiver !== order.buyer && (
                  <Link className="btn" target="_blank" rel="noopener" to={'/customers?id=' + order.receiver}>
                    {c('receiver')} ↗
                  </Link>
                )}
              </div>
              {guest && order.phone_suffix && (
                <div>
                  <strong>
                    {c('guest')} · <bdi dir="ltr">•••• {order.phone_suffix}</bdi>
                  </strong>
                  <div>
                    <button type="button" className="btn" onClick={() => setCard(card ? '' : order.id)}>
                      {c(card ? 'hideCard' : 'showCard')}
                    </button>
                  </div>
                  {card === order.id && (
                    <img
                      style={{
                        display: 'block',
                        maxWidth: '100%',
                        maxHeight: 360,
                        objectFit: 'contain',
                        marginBlock: 12,
                      }}
                      src={apiUrl('/cash/orders/' + order.id + '/card')}
                      alt={c('showCard')}
                      onLoad={() => setViewed(order.id)}
                      onError={() => {
                        setViewed('');
                        setCard('');
                        setError(c('cardFailed'));
                      }}
                    />
                  )}
                </div>
              )}
              <div>
                {c('order')}
                <small>{order.id}</small>
              </div>
              <div>
                {c('location')}{' '}
                <bdi>
                  {order.latitude}, {order.longitude}
                </bdi>
              </div>
              {order.plan && (
                <div>
                  {c('suggested')} · {order.plan.address}
                </div>
              )}
              {pickup && (
                <strong>
                  {c('site')} · {pickup.address}
                </strong>
              )}
              {order.decided_by && (
                <div>
                  {c('operator')} · {order.decided_by}
                </div>
              )}
              {order.payment_reference && (
                <div>
                  {c('payment')} · {order.payment_reference}
                </div>
              )}
              {pickup?.released_at && <div>{format.dateTime(pickup.released_at)}</div>}
            </div>
          </Panel>
          {order.status === 'pending' && (
            <Panel title={c('manual')}>
              <form className="customer-form" onSubmit={(e) => void submit('approve', e)}>
                {choose(false, 'site')}
                {short > 0 && (
                  <div className="cash-line">
                    <strong>
                      {c('short')} · {usd(short)}
                    </strong>
                    <button
                      className="btn"
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setReturnTo(order.id);
                        open(!sites.length ? 'add' : 'receipts', undefined, target);
                      }}
                    >
                      {!sites.length ? c('add') : t('wh.receipts')}
                    </button>
                    {sites.length > 1 && (
                      <button
                        className="btn"
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setReturnTo(order.id);
                          open('transfer', undefined, target);
                        }}
                      >
                        {c('transfer')}
                      </button>
                    )}
                  </div>
                )}
                <label>
                  {c('payment')}
                  <input name="payment" maxLength={250} required />
                </label>
                {guest && check('card', 'cardChecked')}
                {check('identity')}
                {check('paid')}
                <div className="customer-actions">
                  <button
                    className="btn primary"
                    disabled={busy || !!short || (guest && viewed !== order.id)}
                  >
                    {c('approve')}
                  </button>
                  <button className="btn" type="button" disabled={busy} onClick={() => void submit('reject')}>
                    {c('reject')}
                  </button>
                </div>
              </form>
            </Panel>
          )}
          {order.status === 'approved' && pickup && (
            <Panel title={c('release')}>
              <form className="customer-form" autoComplete="off" onSubmit={(e) => void submit('release', e)}>
                <span>{c(guest ? 'guestHelp' : 'codes')}</span>
                {verification('buyer', pickup.buyer_verified)}
                {order.receiver &&
                  order.receiver !== order.buyer &&
                  verification('receiver', pickup.receiver_verified)}
                {sameAdmin ? (
                  <strong>{c('second')}</strong>
                ) : (
                  <>
                    <label>
                      {c('national')}
                      <input name="national" required inputMode="numeric" dir="ltr" />
                    </label>
                    {check('identity', 'document')}
                    {guest && (
                      <GuestCode
                        key={pickup.id}
                        pickup={pickup.id}
                        enabled={!busy && ready && viewed === order.id}
                        suffix={order.phone_suffix}
                      />
                    )}
                    <button
                      className="btn primary"
                      disabled={busy || !ready || (guest && viewed !== order.id)}
                    >
                      {c('release')}
                    </button>
                  </>
                )}
                <button className="btn" disabled={busy} type="button" onClick={() => void submit('cancel')}>
                  {c('cancel')}
                </button>
              </form>
            </Panel>
          )}
        </div>
      )}
    </div>
  );
}

function GuestCode({ pickup, enabled, suffix }: { pickup: string; enabled: boolean; suffix?: string }) {
  const { t } = useI18n();
  const [waiting, setWaiting] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  useEffect(() => {
    if (!waiting) return;
    const timer = setTimeout(() => setWaiting(waiting - 1), 1000);
    return () => clearTimeout(timer);
  }, [waiting]);
  async function send() {
    setBusy(true);
    setError('');
    try {
      const result = await request<{ resend_in: number }>('/cash/pickups/' + pickup + '/guest-code', {
        method: 'POST',
        headers: { 'x-marketbot-intent': 'cash' },
        body: {},
      });
      setWaiting(result.resend_in);
      setSent(true);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="btn"
        disabled={!enabled || busy || waiting > 0}
        onClick={() => void send()}
      >
        {t('cash.sendGuest')} · <bdi dir="ltr">•••• {suffix}</bdi> {waiting > 0 && ' (' + waiting + 's)'}
      </button>
      {sent && <small role="status">{t('cash.sentGuest')}</small>}
      {error && <Notice tone="red">{error}</Notice>}
      <label>
        {t('cash.guestCode')}
        <input
          type="password"
          dir="ltr"
          name="guestCode"
          autoComplete="off"
          required
          inputMode="numeric"
          pattern="[0-9۰-۹٠-٩]{6}"
          maxLength={6}
          placeholder="••••••"
        />
      </label>
    </>
  );
}
