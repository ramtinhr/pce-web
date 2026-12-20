import { useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { DataTable, Notice, Panel } from '../../shared/ui';
import '../customers/customers.css';

type Customer = { id: string; display_name: string; username: string };
type Referral = {
    id: string; code: string; label: string | null; display_name: string;
    username: string; signup_goal: number; completed_signups: number; is_default: boolean;
};

export default function ReferralsPage() {
    const { t } = useI18n();
    const [search, setSearch] = useState('');
    const [query, setQuery] = useState('');
    const [user, setUser] = useState('');
    const [label, setLabel] = useState('');
    const [goal, setGoal] = useState('5');
    const [offset, setOffset] = useState(0);
    const [busy, setBusy] = useState(false);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');
    const pending = useRef(false);
    const users = useLiveQuery({
        errorBanner: 'none', queryKey: ['referral-customers', query], enabled: Boolean(query),
        queryFn: ({ signal }) => request<{ users: Customer[] }>('/users', { params: { q: query, limit: 25 }, signal }),
    });
    const referrals = useLiveQuery({
        errorBanner: 'none', queryKey: ['referrals', offset],
        queryFn: ({ signal }) => request<{ referrals: Referral[]; has_more: boolean }>('/referrals', { params: { offset }, signal }),
    });

    async function create(event: React.FormEvent) {
        event.preventDefault();
        if (pending.current || !user) return;
        pending.current = true;
        setBusy(true);
        setError('');
        setMessage('');
        try {
            const result = await request<{ referral: Referral }>('/referrals', {
                method: 'POST', body: { owner_id: user, label, signup_goal: Number(goal) },
            });
            setLabel('');
            setMessage(result.referral.code);
            if (offset) setOffset(0);
            else await referrals.refetch();
        } catch (failure) {
            setError(failure instanceof Error ? failure.message : t('referrals.failed'));
        } finally {
            pending.current = false;
            setBusy(false);
        }
    }

    return <div className="customers-workspace">
        <Panel title={t('referrals.create')}>
            <form className="customer-form" onSubmit={(event) => {
                event.preventDefault();
                setUser('');
                setQuery(search.trim());
            }}>
                <label>{t('customers.search')}<input required maxLength={100} value={search} onChange={(event) => setSearch(event.target.value)} /></label>
                <button className="btn" disabled={busy || users.isFetching}>{t('customers.search')}</button>
            </form>
            {users.error && <Notice tone="red">{users.error.message}</Notice>}
            {query && users.data?.users.length === 0 && <Notice>{t('customers.empty')}</Notice>}
            <form className="customer-form" onSubmit={create}>
                <fieldset className="customer-field-grid" disabled={busy}>
                    <label>{t('customers.customer')}<select required value={user} onChange={(event) => setUser(event.target.value)}>
                        <option value="">—</option>
                        {users.data?.users.map((customer) => <option key={customer.id} value={customer.id}>{customer.display_name} (@{customer.username})</option>)}
                    </select></label>
                    <label>{t('referrals.label')}<input maxLength={100} value={label} onChange={(event) => setLabel(event.target.value)} /></label>
                    <label>{t('referrals.goal')}<input required type="number" min={1} max={1000000} step={1} value={goal} onChange={(event) => setGoal(event.target.value)} /></label>
                    <div className="customer-actions"><button className="btn primary" disabled={!user}>{t('referrals.create')}</button></div>
                </fieldset>
            </form>
            {message && <Notice>{t('referrals.created')} <bdi>{message}</bdi></Notice>}
            {error && <Notice tone="red">{error}</Notice>}
        </Panel>
        <Panel title={t('referrals.title')}>
            {referrals.error && <Notice tone="red">{referrals.error.message}</Notice>}
            <DataTable rows={referrals.data?.referrals} rowKey={(row) => row.id} loading={t('customers.loading')} empty={{ text: t('referrals.empty') }} columns={[
                { key: 'owner', header: t('customers.customer'), cell: (row) => row.display_name || row.username },
                { key: 'code', header: t('referrals.code'), cell: (row) => <bdi>{row.code}</bdi> },
                { key: 'label', header: t('referrals.label'), cell: (row) => row.label ?? (row.is_default ? t('referrals.default') : '—') },
                { key: 'goal', header: t('referrals.goal'), cell: (row) => row.signup_goal },
                { key: 'progress', header: t('referrals.completed'), cell: (row) => row.completed_signups },
            ]} />
            <div className="customer-pagination">
                <button className="btn" disabled={!offset || referrals.isFetching} onClick={() => setOffset(offset - 50)}>{t('customers.previous')}</button>
                <button className="btn" disabled={!referrals.data?.has_more || referrals.isFetching} onClick={() => setOffset(offset + 50)}>{t('customers.next')}</button>
            </div>
        </Panel>
    </div>;
}
