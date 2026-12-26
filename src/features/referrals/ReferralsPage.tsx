import { useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { DataTable, Notice, Panel } from '../../shared/ui';
import '../customers/customers.css';

import { ReferralUserPicker, type ReferralUser } from './ReferralUserPicker';

type Referral = {
    id: string; code: string; label: string | null; display_name: string;
    username: string; signup_goal: number; fee_discount_bps: number; completed_signups: number; is_default: boolean;
};

export default function ReferralsPage() {
    const { t } = useI18n();
    const [user, setUser] = useState<ReferralUser | null>(null);
    const [label, setLabel] = useState('');
    const [goal, setGoal] = useState('5');
    const [discount, setDiscount] = useState('0');
    const [editing, setEditing] = useState<Referral | null>(null);
    const [offset, setOffset] = useState(0);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const pending = useRef(false);
    const referrals = useLiveQuery({
        errorBanner: 'none', queryKey: ['referrals', offset],
        queryFn: ({ signal }) => request<{ referrals: Referral[]; has_more: boolean }>('/referrals', { params: { offset }, signal }),
    });

    async function save(event: React.FormEvent) {
        event.preventDefault();
        if (pending.current || (!editing && !user)) return;
        pending.current = true;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            const fee_discount_bps = Number(discount);
            if (editing) {
                await request(`/referrals/${editing.id}`, { method: 'PATCH', body: { fee_discount_bps } });
                setMessage(editing.code);
                setEditing(null);
                await referrals.refetch();
            } else if (user) {
                const result = await request<{ referral: Referral }>('/referrals', {
                    method: 'POST', body: { owner_id: user.id, label, signup_goal: Number(goal), fee_discount_bps },
                });
                setLabel('');
                setMessage(result.referral.code);
                if (offset) setOffset(0);
                else await referrals.refetch();
            }
            setDiscount('0');
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : t('referrals.failed'));
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }

    return <div className="customers-workspace">
        <Panel title={editing ? `${t('referrals.editDiscount')} · ${editing.code}` : t('referrals.create')}>
            <form className="customer-form" onSubmit={save}>
                <fieldset className="customer-field-grid" disabled={busy}>
                    {!editing && <>
                        <ReferralUserPicker value={user} onChange={setUser} disabled={busy} />
                        <label>{t('referrals.label')}<input maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} /></label>
                        <label>{t('referrals.goal')}<input required type="number" min={1} max={1000000} step={1} value={goal} onChange={(event) => setGoal(event.target.value)} /></label>
                    </>}
                    <label>{t('referrals.discount')}<input required type="number" min={0} max={10000} step={1} value={discount} onChange={(event) => setDiscount(event.target.value)} /></label>
                    <div className="customer-actions">
                        <button className="btn primary" disabled={!editing && !user}>{t(editing ? 'customers.save' : 'referrals.create')}</button>
                        {editing && <button type="button" className="btn" onClick={() => { setEditing(null); setDiscount('0'); }}>{t('customers.cancel')}</button>}
                    </div>
                </fieldset>
            </form>
            {message && <Notice>{t('referrals.saved')} <bdi>{message}</bdi></Notice>}
            {error && <Notice tone="red">{error}</Notice>}
        </Panel>
        <Panel title={t('referrals.title')}>
            {referrals.error && <Notice tone="red">{referrals.error.message}</Notice>}
            <DataTable rows={referrals.data?.referrals} rowKey={(row) => row.id} loading={t('customers.loading')} empty={{ text: t('referrals.empty') }} columns={[
                { key: 'owner', header: t('customers.customer'), cell: (row) => row.display_name || row.username },
                { key: 'code', header: t('referrals.code'), cell: (row) => <bdi>{row.code}</bdi> },
                { key: 'label', header: t('referrals.label'), cell: (row) => row.label ?? (row.is_default ? t('referrals.default') : '—') },
                { key: 'goal', header: t('referrals.goal'), cell: (row) => row.signup_goal },
                { key: 'discount', header: t('referrals.discount'), cell: (row) => row.fee_discount_bps },
                { key: 'settings', header: t('referrals.settings'), cell: (row) => <button className="btn" disabled={busy} onClick={() => {
                    setEditing(row);
                    setDiscount(String(row.fee_discount_bps));
                    setMessage('');
                    setError('');
                }}>{t('referrals.editDiscount')}</button> },
                { key: 'progress', header: t('referrals.completed'), cell: (row) => row.completed_signups },
            ]} />
            <div className="customer-pagination">
                <button className="btn" disabled={!offset || referrals.isFetching} onClick={() => setOffset(offset - 50)}>{t('customers.previous')}</button>
                <button className="btn" disabled={!referrals.data?.has_more || referrals.isFetching} onClick={() => setOffset(offset + 50)}>{t('customers.next')}</button>
            </div>
        </Panel>
    </div>;
}
