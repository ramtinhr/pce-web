import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { useI18n } from '../../i18n';
import { apiUrl, request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { confirmDialog, DataTable, Notice, Panel } from '../../shared/ui';
import './customers.css';

type Review = {
    id: string;
    user_id: string;
    display_name: string;
    username: string;
    created_at: string;
    target_level: number;
    checks: string[];
};

export default function KycPage() {
    const { t, format } = useI18n();
    const cache = useQueryClient();
    const [offset, setOffset] = useState(0);
    const [selected, setSelected] = useState<Review | null>(null);
    const [checks, setChecks] = useState<string[]>([]);
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [imageLoaded, setImageLoaded] = useState(false);
    const [saved, setSaved] = useState(false);
    const queue = useLiveQuery({
        errorBanner: 'none',
        queryKey: ['kyc-reviews', offset],
        queryFn: ({ signal }) => request<{ reviews: Review[]; has_more: boolean }>('/kyc/reviews', { params: { offset }, signal }),
    });

    function select(row: Review | null) {
        setImageLoaded(false);
        setSelected(row);
        setError('');
        setSaved(false);
        setReason('');
        setChecks([]);
    }

    async function decide(decision: 'approved' | 'rejected') {
        if (!selected || busy || !reason.trim()) return;
        const confirmed = await confirmDialog({
            title: t('kyc.' + decision),
            message: <><p>{selected.display_name} · @{selected.username} · {t('customers.kyc')} {selected.target_level}</p><p>{reason}</p></>,
            confirmLabel: t('customers.confirm'),
            tone: decision === 'approved' ? 'default' : 'danger',
        });
        if (!confirmed) return;
        setBusy(true);
        setError('');
        try {
            await request('/kyc/reviews/' + selected.id + '/decision', {
                method: 'POST', headers: { 'x-marketbot-intent': 'kyc-review' },
                body: { decision, checks, reason: reason.trim() },
            });
            select(null);
            setSaved(true);
            if (offset && queue.data?.reviews.length === 1) setOffset(offset - 50);
            await Promise.all([['kyc-reviews'], ['customers'], ['customer', selected.user_id]].map(
                queryKey => cache.invalidateQueries({ queryKey }),
            ));
        } catch (failure) {
            setError((failure as Error).message);
            await queue.refetch();
        } finally {
            setBusy(false);
        }
    }

    return <div className="customers-workspace">
        {saved && <Notice tone="green">{t('customers.saved')}</Notice>}
        {queue.error && <Notice tone="red">{queue.error.message}</Notice>}
        {selected ? <Panel title={selected.display_name + ' · @' + selected.username} hint={t('kyc.instructions')}>
            <div className="customer-form">
                <div className="customer-actions">
                    <button className="btn" disabled={busy} onClick={() => select(null)}>{t('kyc.back')}</button>
                    <Link className="btn" target="_blank" rel="noopener" to={'/customers?id=' + selected.user_id}>{t('customers.profile')} ↗</Link>
                </div>
                <strong>{t('customers.kyc')} {selected.target_level} · {format.dateTime(selected.created_at)}</strong>
                {selected.target_level === 1 && <a target="_blank" rel="noopener noreferrer"
                    href={apiUrl('/kyc/reviews/' + selected.id + '/document')}>
                    <img alt={t('kyc.government_id')} style={{ maxWidth: '100%', maxHeight: 420, borderRadius: 12 }}
                        src={apiUrl('/kyc/reviews/' + selected.id + '/document')}
                        onLoad={() => setImageLoaded(true)} onError={() => setImageLoaded(false)} />
                </a>}
                {selected.checks.map(check => <label key={check} style={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <input type="checkbox" style={{ width: 18, height: 18 }} disabled={busy} checked={checks.includes(check)}
                        onChange={event => setChecks(event.target.checked ? [...checks, check] : checks.filter(value => value !== check))} />
                    {t('kyc.' + check)}
                </label>)}
                <label>{t('kyc.reason')}<textarea required maxLength={500} disabled={busy} value={reason} onChange={event => setReason(event.target.value)} /></label>
                {error && <Notice tone="red">{error}</Notice>}
                <div className="customer-actions">
                    <button className="btn primary" disabled={busy || (selected.target_level === 1 && !imageLoaded) || !reason.trim() || !selected.checks.length || checks.length !== selected.checks.length}
                        onClick={() => void decide('approved')}>{t('kyc.approved')}</button>
                    <button className="btn" disabled={busy || !reason.trim()} onClick={() => void decide('rejected')}>{t('kyc.rejected')}</button>
                </div>
            </div>
        </Panel> : <Panel title={t('kyc.queue')}>
            <DataTable rows={queue.data?.reviews} rowKey={row => row.id} loading={t('customers.loading')} empty={{ text: t('kyc.empty') }} columns={[
                { key: 'name', header: t('customers.customer'), cell: row => <div className="customer-name"><strong>{row.display_name}</strong><small>@{row.username}</small></div> },
                { key: 'level', header: t('kyc.target'), cell: row => row.target_level },
                { key: 'created', header: t('kyc.submitted'), cell: row => format.dateTime(row.created_at) },
                { key: 'review', header: '', cell: row => <button className="btn" onClick={() => select(row)}>{t('kyc.review')}</button> },
            ]} />
            <div className="customer-pagination">
                <button className="btn" disabled={!offset || queue.isFetching} onClick={() => setOffset(offset - 50)}>{t('customers.previous')}</button>
                <button className="btn" disabled={!queue.data?.has_more || queue.isFetching} onClick={() => setOffset(offset + 50)}>{t('customers.next')}</button>
            </div>
        </Panel>}
    </div>;
}
