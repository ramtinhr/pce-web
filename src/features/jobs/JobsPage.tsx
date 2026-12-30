import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { confirmDialog, Notice } from '../../shared/ui';
import './jobs.css';

const lanes = ['sms', 'finance', 'crypto', 'maintenance'];
const states = ['waiting', 'active', 'retrying', 'failed', 'completed', 'expired', 'cancelled'];
type Job = {
  id: string;
  reference: string;
  kind: string;
  queue: string;
  state: string;
  attempts: number;
  max_attempts: number | null;
  created_at: string;
  updated_at: string;
  run_at: string;
  expires_at?: string;
  provider?: string;
  error_code?: string;
};
type Event = {
  at: string;
  state: string;
  attempt: number;
  actor?: string;
  provider?: string;
  error_code?: string;
};
type Summary = {
  providers: { provider: string; accepted: number; failures: number }[];
  workers: { online: number; time: string; last_seen: string | null };
  summary: { queue: string; state: string; count: number }[];
  history: { hour: string; completed: number; failed: number }[];
  jobs: Job[];
  more: boolean;
};
function Badge({ state }: { state: string }) {
  const { t } = useI18n();
  return (
    <span className="jq-badge" data-state={state}>
      {t('jobs.' + state)}
    </span>
  );
}
export default function JobsPage() {
  const { t, format, locale } = useI18n();
  const label = (key: string) => t('jobs.' + key);
  const [params] = useSearchParams();
  const [q, search] = useState(params.get('q') ?? '');
  const [queue, select] = useState('');
  const [state, filter] = useState('');
  const [offset, page] = useState(0);
  const [selected, open] = useState<Job>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [live, setLive] = useState(true);
  const modal = useRef<HTMLDialogElement>(null);
  const query = useQuery({
    queryKey: ['jobs', queue, state, q, offset],
    queryFn: ({ signal }) =>
      request<Summary>('/jobs', { params: { queue, state, q: q.trim(), offset }, signal }),
    refetchInterval: live ? 5000 : false,
  });
  const trace = useQuery({
    queryKey: ['job-trace', selected?.id],
    enabled: !!selected,
    queryFn: ({ signal }) => request<{ events: Event[] }>('/jobs/' + selected!.id, { signal }),
    refetchInterval: live && selected ? 4000 : false,
  });
  useEffect(() => {
    if (selected) modal.current?.showModal();
    else modal.current?.close();
  }, [selected]);
  const data = query.data;
  const num = (n: number) => format.number(n);
  const count = (status: string, group = '') =>
    data?.summary
      .filter((x) => x.state === status && (!group || x.queue === group))
      .reduce((n, x) => n + x.count, 0) ?? 0;
  const job = data?.jobs.find((j) => j.id === selected?.id) ?? selected;
  const status = job?.queue === 'crypto' ? job.state : (trace.data?.events[0]?.state ?? job?.state);
  const timeline = Array.from({ length: 24 }, (_, i) => {
    const time = Math.floor(Date.parse(data?.workers.time ?? new Date().toISOString()) / 3600000) - 23 + i;
    const bucket = data?.history.find((x) => Date.parse(x.hour) === time * 3600000);
    return {
      label: new Date(time * 3600000).toLocaleTimeString(locale, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }),
      ok: bucket?.completed ?? 0,
      bad: bucket?.failed ?? 0,
    };
  });
  const peak = Math.max(1, ...timeline.map((x) => x.ok + x.bad));
  async function retry(j: Job) {
    if (busy) return;
    modal.current?.close();
    const confirmed = await confirmDialog({
      title: label('retry'),
      message: label('confirm') + ' · ' + j.id,
      confirmLabel: label('retry'),
      tone: 'warning',
    });
    if (!confirmed) return;
    setBusy(true);
    setError('');
    try {
      await request('/jobs/' + j.id + '/retry', {
        method: 'POST',
        headers: { 'x-marketbot-intent': 'retry-job' },
        body: {},
      });
      filter('');
      select('');
      search(j.id);
      page(0);
      await query.refetch();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="jq">
      <div className="jq-toolbar">
        <div>
          <span className="jq-signal" data-online={!!data?.workers.online} />
          <strong>
            {data
              ? num(data.workers.online) + ' ' + label(data.workers.online === 1 ? 'worker' : 'workers')
              : t('status.loading')}
          </strong>
          {data && (
            <small>
              {' '}
              · {label('updated')} {format.dateTime(data.workers.time)}
            </small>
          )}
        </div>
        <div>
          <button className="btn" onClick={() => setLive(!live)}>
            {live ? 'Ⅱ  ' + label('pause') : '▷  ' + label('resume')}
          </button>{' '}
          <button className="btn" disabled={query.isFetching} onClick={() => void query.refetch()}>
            ↻ {t('common.refresh')}
          </button>
        </div>
      </div>
      {data && !data.workers.online && <Notice tone="red">{label('offline')}</Notice>}
      {(query.error || error) && <Notice tone="red">{error || query.error?.message}</Notice>}
      <div className="jq-stats">
        {['waiting', 'active', 'retrying', 'failed', 'completed'].map((k) => (
          <button
            key={k}
            aria-pressed={state === k}
            onClick={() => {
              filter(state === k ? '' : k);
              page(0);
            }}
          >
            <Badge state={k} />
            <strong>{data ? num(count(k)) : '—'}</strong>
            {k === 'completed' && <small>{label('day')}</small>}
          </button>
        ))}
      </div>
      <div className="jq-grid">
        <section>
          <div className="jq-toolbar">
            <h3>{label('activity')}</h3>
            <small>{label('day')}</small>
          </div>
          <div className="jq-chart" dir="ltr">
            {timeline.map((x, i) => (
              <div
                key={i}
                tabIndex={0}
                aria-label={
                  x.label + ' · ' + label('completed') + ' ' + x.ok + ' · ' + label('failed') + ' ' + x.bad
                }
              >
                <i style={{ height: (x.bad / peak) * 100 + '%' }} />
                <b style={{ height: (x.ok / peak) * 100 + '%' }} />
                <span>
                  {x.label}
                  <br />
                  {label('completed')} {num(x.ok)}
                  <br />
                  {label('failed')} {num(x.bad)}
                </span>
              </div>
            ))}
          </div>
          <div dir="ltr" className="jq-axis">
            {[0, 6, 12, 18, 23].map((i) => (
              <small key={i}>{timeline[i].label}</small>
            ))}
          </div>
          <div className="jq-legend">
            <Badge state="completed" />
            <Badge state="failed" />
          </div>
        </section>
        <section>
          <h3>{label('queues')}</h3>
          <div className="jq-lanes">
            {lanes.map((k) => (
              <button
                key={k}
                aria-pressed={queue === k}
                onClick={() => {
                  select(queue === k ? '' : k);
                  page(0);
                }}
              >
                <strong>{label(k)}</strong>
                <small>
                  {num(count('waiting', k) + count('retrying', k) + count('active', k))} {label('open')}
                </small>
                <span className={count('failed', k) ? 'jq-warn' : ''}>
                  {num(count('failed', k))} {label('failed')}
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
      {data && data.providers.length > 0 && (
        <section className="jq-providers">
          <h3>
            {label('providers')} <small> · {label('day')}</small>
          </h3>
          {data.providers.map((item) => (
            <div key={item.provider}>
              <strong>{item.provider}</strong>
              <small>
                {num(item.accepted)} {label('accepted')}
              </small>
              <span className={item.failures ? 'jq-warn' : ''}>
                {num(item.failures)} {label('errors')}
              </span>
            </div>
          ))}
        </section>
      )}
      <section>
        <div className="jq-toolbar">
          <h3>{label('register')}</h3>
          <div className="jq-tools">
            <input
              dir="ltr"
              type="search"
              value={q}
              maxLength={36}
              aria-label={label('find')}
              placeholder={label('find')}
              onChange={(e) => {
                search(e.target.value.trim().replace(/[^a-f0-9-]/gi, ''));
                page(0);
              }}
            />
            <select
              value={queue}
              aria-label={label('queues')}
              onChange={(e) => {
                select(e.target.value);
                page(0);
              }}
            >
              <option value="">{label('allQueues')}</option>
              {lanes.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select>
            <select
              value={state}
              aria-label={t('common.status')}
              onChange={(e) => {
                filter(e.target.value);
                page(0);
              }}
            >
              <option value="">{label('allStates')}</option>
              {states.map((k) => (
                <option key={k} value={k}>
                  {label(k)}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="jq-scroll">
          <table>
            <thead>
              <tr>
                {['job', 'queues', 'status', 'attempts', 'updated', 'trace'].map((k) => (
                  <th key={k}>{label(k)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.jobs.map((j) => (
                <tr key={j.id}>
                  <td>
                    <strong>{label(j.kind)}</strong>
                    <small dir="ltr">{j.id.slice(0, 8)}</small>
                  </td>
                  <td>{label(j.queue)}</td>
                  <td>
                    <Badge state={j.state} />
                  </td>
                  <td>{num(j.attempts)}</td>
                  <td>{format.dateTime(j.updated_at)}</td>
                  <td>
                    <button className="btn mt-small" onClick={() => open(j)}>
                      {label('trace')}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!data?.jobs.length && (
          <p className="jq-empty">{query.isLoading ? t('status.loading') : label('empty')}</p>
        )}
        <div className="jq-pages">
          <button className="btn" disabled={!offset} onClick={() => page(offset - 25)}>
            {t('customers.previous')}
          </button>
          {num(1 + offset / 25)}
          <button className="btn" disabled={!data?.more} onClick={() => page(offset + 25)}>
            {t('customers.next')}
          </button>
        </div>
      </section>
      <dialog ref={modal} onClose={() => open(undefined)} aria-label={label('trace')}>
        {job && (
          <>
            <div className="jq-toolbar">
              <h3>{label(job.kind)}</h3>
              <button className="btn" aria-label={label('close')} onClick={() => open(undefined)}>
                ×
              </button>
            </div>
            <Badge state={status!} />
            <dl>
              {[
                ['id', job.id],
                ['reference', job.reference],
                ['created', format.dateTime(job.created_at)],
                ['attempts', num(job.attempts)],
                ['next', status === 'retrying' || status === 'waiting' ? format.dateTime(job.run_at) : ''],
                ['expires', job.expires_at ? format.dateTime(job.expires_at) : ''],
              ].map(([k, v]) =>
                v ? (
                  <div key={k}>
                    <dt>{label(k)}</dt>
                    <dd dir="ltr">{v}</dd>
                  </div>
                ) : null,
              )}
            </dl>
            <h3>{job.queue === 'crypto' ? label('custody') : label('trace')}</h3>
            {trace.error && <Notice tone="red">{trace.error.message}</Notice>}
            <ol>
              {trace.data?.events.map((event, i) => (
                <li key={i}>
                  <strong>{label(event.state)}</strong> · {format.dateTime(event.at)}{' '}
                  <small>
                    {label('attempts')} {num(event.attempt)} {event.provider} {event.actor}
                  </small>
                  {event.error_code && <code className="jq-warn">{event.error_code}</code>}
                </li>
              ))}
            </ol>
            {status === 'failed' &&
              (['finance', 'maintenance'].includes(job.queue) ? (
                <button className="btn primary" disabled={busy} onClick={() => void retry(job)}>
                  {label('retry')}
                </button>
              ) : (
                <Notice>{label(job.queue === 'sms' ? 'fresh' : 'reconcile')}</Notice>
              ))}
          </>
        )}
      </dialog>
    </div>
  );
}
