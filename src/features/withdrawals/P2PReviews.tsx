import { useI18n } from '../../i18n';
import { useState } from 'react';
import { request } from '../../shared/api';
import { useLiveQuery } from '../../shared/hooks';
import { confirmDialog, Notice, Panel } from '../../shared/ui';
interface Payment {
    id: string; amount: string; payer_id: string; receiver_id: string; description: string;
    receipt: string; receipt_reference: string; status: string; revision: string; review_reason: string | null;
}
export function P2PReviews() {
    const { t } = useI18n();
    const [status, setStatus] = useState('admin_review');
    const [reasons, setReasons] = useState<Record<string,string>>({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const query = useLiveQuery({ queryKey: ['p2p-reviews', status], queryFn: ({signal}) => request<{payments: Payment[]}>('/p2p/payments',{params:{status},signal}), errorBanner:'message' });
    async function review(p: Payment, decision: 'settled' | 'rejected') {
        if (busy) return;
        setBusy(true); setError('');
        try {
            if (!await confirmDialog({
                title: t('p2p.title'),
                tone: decision === 'settled' ? 'warning' : 'danger',
                message: <>
                    <p><bdi>{p.amount} IRT</bdi> · <bdi>{p.id}</bdi></p>
                    <p>{t(decision === 'settled' ? 'p2p.approvePrompt' : 'p2p.rejectPrompt')}</p>
                </>,
                confirmLabel: t(decision === 'settled' ? 'p2p.approve' : 'p2p.reject'),
            })) return;
            await request(`/p2p/payments/${encodeURIComponent(p.id)}/review`, {method:'POST',headers:{'x-marketbot-intent':'p2p-review'},body:{decision,reason:reasons[p.id],revision:p.revision}});
            await query.refetch();
        } catch(e) { setError((e as Error).message); }
        finally { setBusy(false); }
    }
    return <Panel title={t('p2p.title')} hint={t('p2p.hint')} count={query.data?.payments.length}>
        <div className="filters">
            <label>{t('common.status')}
                <select value={status} disabled={busy} onChange={e => { setError(''); setStatus(e.target.value); }}>
                    {['admin_review', 'awaiting_confirmation', 'settled', 'rejected'].map(value =>
                        <option key={value} value={value}>{t(`p2p.${value}`)}</option>)}
                </select>
            </label>
            <button className="btn" disabled={busy || query.isFetching} onClick={() => void query.refetch()}>{t('common.refresh')}</button>
        </div>
        {(error || query.isError) && <Notice tone="red">{error || query.error?.message}</Notice>}
        {query.isPending && <div className="skeleton">{t('status.loading')}</div>}
        {query.isSuccess && !query.data.payments.length && <div className="empty-state">{t('ops.empty')}</div>}
        <div className="payment-reviews">
            {query.data?.payments.map(p => <article key={p.id}>
                <header><strong><bdi>{p.amount} IRT</bdi></strong><bdi>{p.id}</bdi></header>
                <dl>
                    <div><dt>{t('p2p.payer')}</dt><dd><bdi>{p.payer_id}</bdi></dd></div>
                    <div><dt>{t('p2p.receiver')}</dt><dd><bdi>{p.receiver_id}</bdi></dd></div>
                    <div><dt>{t('p2p.reference')}</dt><dd><bdi>{p.receipt_reference || '—'}</bdi></dd></div>
                </dl>
                {p.description && <p dir="auto">{p.description}</p>}
                {p.receipt && <details>
                    <summary>{t('p2p.receipt')}</summary>
                    <a href={p.receipt} target="_blank" rel="noreferrer"><img loading="lazy" src={p.receipt} alt={t('p2p.receipt')} /></a>
                </details>}
                {p.review_reason && <p dir="auto">{p.review_reason}</p>}
                {p.status === 'admin_review' && <fieldset disabled={busy || query.isError} className="filter-field">
                    <label htmlFor={`reason-${p.id}`}>{t('p2p.reason')}</label>
                    <textarea id={`reason-${p.id}`} maxLength={1000} value={reasons[p.id] || ''}
                        onChange={e => setReasons({ ...reasons, [p.id]: e.target.value })} />
                    <div className="mt-row">
                        <button className="btn primary" disabled={!reasons[p.id]?.trim()} onClick={() => void review(p,'settled')}>{t('p2p.approve')}</button>
                        <button className="btn mt-danger" disabled={!reasons[p.id]?.trim()} onClick={() => void review(p,'rejected')}>{t('p2p.reject')}</button>
                    </div>
                </fieldset>}
            </article>)}
        </div>
    </Panel>;
}
