import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { request } from '../../shared/api/client';
import { useI18n } from '../../i18n';
import { confirmDialog, Notice, Panel } from '../../shared/ui';
import './customers.css';

type Group = { threshold_irt: string | null; code: string; maker_fee_bps: number; taker_fee_bps: number };
type Rule = {
    scope: string; tier: string; operation: string; asset: string; enabled: boolean;
    per_transaction: string | null; daily: string | null; monthly: string | null; fee_bps: number | null;
};
function useGroups() {
    return useLiveQuery({ queryKey: ['fee-groups'], queryFn: ({ signal }) =>
        request<{ fee_groups: Group[] }>('/fee-groups', { signal }) });
}

export function UserTier({ id, busy, run }: {
    id: string; busy: boolean; run: (action: () => Promise<unknown>) => Promise<void>;
}) {
    const { t } = useI18n();
    const groups = useGroups();
    const policy = useLiveQuery({ queryKey: ['customer', id, 'policy'], queryFn: ({ signal }) =>
        request<{ vip: { manual_group: string | null }; trading: { fee_group_code: string } }>('/users/' + id + '/account-policy', { signal }) });
    const [choice, setChoice] = useState('');
    const current = policy.data && (policy.data.vip.manual_group ?? '@auto');
    const label = (code: string | undefined) => code === '@auto' ? t('policy.auto') : code;
    return <Panel title={t('policy.group')}>
        <div className="customer-form">
            {policy.error && <Notice tone="red">{policy.error.message}</Notice>}
            <select aria-label={t('policy.group')} disabled={busy || !current} value={choice || current || ''} onChange={e => setChoice(e.target.value)}>
                <option value="@auto">{t('policy.auto')}{current === '@auto' ? ' · ' + policy.data?.trading.fee_group_code : ''}</option>
                {groups.data?.fee_groups.map(g => <option key={g.code}>{g.code}</option>)}
            </select>
            <button className="btn" disabled={busy || !choice || choice === current} onClick={async () => {
                if (await confirmDialog({ title: t('policy.group'), message: label(current) + ' → ' + label(choice), confirmLabel: t('customers.confirm') }))
                    await run(() => request('/users/' + id + '/fee-group', { method: 'PUT', body: { fee_group_code: choice === '@auto' ? null : choice } }));
            }}>{t('customers.save')}</button>
        </div>
    </Panel>;
}

export default function PolicyPage() {
    const { t } = useI18n();
    const cache = useQueryClient();
    const groups = useGroups();
    const policy = useLiveQuery({ queryKey: ['account-policy'], queryFn: ({ signal }) =>
        request<{ rules: Rule[]; assets: string[] }>('/account-policy', { signal }) });
    const [scope, setScope] = useState('kyc');
    const [tier, setTier] = useState('0');
    const [operation, setOperation] = useState('withdrawal');
    const [coin, setCoin] = useState('IRT');
    const [group, setGroup] = useState('standard');
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState('');
    const [saved, setSaved] = useState(false);
    const funding = operation === 'deposit' || operation === 'withdrawal';
    const asset = funding ? coin : '*';
    const selected = policy.data?.rules.find(r => r.scope === scope && r.tier === tier && r.operation === operation && r.asset === asset);
    const selectedGroup = groups.data?.fee_groups.find(g => g.code === group);
    const groupOptions = groups.data?.fee_groups.map(g => <option key={g.code}>{g.code}</option>);
    async function save(url: string, body: object, title: string) {
        if (busy || !await confirmDialog({ title, message: t('policy.confirm'), confirmLabel: t('customers.confirm') })) return;
        setBusy(true);
        setFailure('');
        setSaved(false);
        try {
            await request(url, { method: 'PUT', body, headers: { 'x-marketbot-intent': 'account-policy' } });
            await Promise.all(['account-policy', 'fee-groups', 'customer'].map(key => cache.invalidateQueries({ queryKey: [key] })));
            setSaved(true);
        } catch (error) {
            setFailure((error as Error).message);
        } finally {
            setBusy(false);
        }
    }
    const error = failure || policy.error?.message || groups.error?.message;
    return <div className="customers-workspace">
        {error && <Notice tone="red">{error}</Notice>}
        {saved && <Notice tone="green">{t('customers.saved')}</Notice>}
        <div className="customer-detail-grid">
            <Panel title={t('policy.rules')} hint={t('policy.hint')}>
                <form className="customer-form" onSubmit={event => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const value = (key: string) => form.get(key) || null;
                    void save('/account-policy', {
                        scope, tier, operation, asset, enabled: form.has('enabled'),
                        per_transaction: value('per_transaction'), daily: value('daily'), monthly: value('monthly'),
                        fee_bps: value('fee') === null ? null : Number(value('fee')),
                    }, [scope, tier, t('policy.' + operation), asset].join(' · '));
                }}>
                    <fieldset disabled={busy || !policy.data || !groups.data} className="customer-field-grid">
                        <label>{t('policy.scope')}<select value={scope} onChange={e => {
                            setScope(e.target.value); setTier(e.target.value === 'kyc' ? '0' : 'standard');
                        }}><option value="kyc">KYC</option><option value="vip">VIP</option></select></label>
                        <label>{t('policy.tier')}<select value={tier} onChange={e => setTier(e.target.value)}>
                            {scope === 'kyc' ? [0,1,2,3].map(n => <option key={n}>{n}</option>) : groupOptions}
                        </select></label>
                        <label>{t('customers.operation')}<select value={operation} onChange={e => setOperation(e.target.value)}>
                            {['deposit','withdrawal','trade','credit'].map(op => <option key={op} value={op}>{t('policy.' + op)}</option>)}
                        </select></label>
                        {funding && <label>{t('customers.asset')}<select value={coin} onChange={e => setCoin(e.target.value)}>
                            {policy.data?.assets.map(a => <option key={a}>{a}</option>)}
                        </select></label>}
                    </fieldset>
                    <fieldset className="customer-field-grid" disabled={busy || !policy.data || !groups.data}
                        key={[scope,tier,operation,asset,JSON.stringify(selected)].join('/')}>
                        <label>{t('policy.enabled')}<input type="checkbox" name="enabled" style={{width:20}} defaultChecked={selected?.enabled ?? true}/></label>
                        {funding && (['per_transaction','daily','monthly'] as const).map(key =>
                            <label key={key}>{t('policy.' + key)} · {asset}<input name={key} dir="ltr" inputMode="decimal"
                                pattern={asset === 'IRT' ? '[0-9]{1,18}' : '[0-9]{1,18}([.][0-9]{1,18})?'} defaultValue={selected?.[key] ?? ''}/></label>)}
                        {funding && scope === 'vip' && <label>{t('policy.fee')}<input type="number" name="fee" min="0" max="9999" defaultValue={selected?.fee_bps ?? ''}/></label>}
                        <div className="customer-span"><button className="btn primary">{t('customers.save')}</button></div>
                    </fieldset>
                </form>
            </Panel>
            <Panel title={t('policy.group')} hint={t('policy.bps')}>
                <form className="customer-form" onSubmit={event => {
                    event.preventDefault();
                    const form = new FormData(event.currentTarget);
                    const code = group || String(form.get('code'));
                    void save('/fee-groups/' + encodeURIComponent(code), {
                        threshold_irt: form.get('threshold') || null,
                        maker_fee_bps: Number(form.get('maker')), taker_fee_bps: Number(form.get('taker')),
                    }, code);
                }}>
                    <fieldset disabled={busy || !groups.data} className="customer-field-grid" key={group + JSON.stringify(selectedGroup)}>
                        <label className="customer-span">{t('policy.group')}<select value={group} onChange={e => setGroup(e.target.value)}>
                            {groupOptions}<option value="">{t('policy.new')}</option>
                        </select></label>
                        {!group && <label className="customer-span">{t('policy.code')}<input name="code" required pattern="[a-z0-9][a-z0-9_\x2d]{0,39}" /></label>}
                        {group !== 'standard' && group !== 'institutional' && <label className="customer-span">
                            {t('policy.threshold')}
                            <input name="threshold" dir="ltr" inputMode="numeric" pattern="[1-9][0-9]{0,17}" defaultValue={selectedGroup?.threshold_irt ?? ''} />
                            <small>{t('policy.thresholdHint')}</small>
                        </label>}
                        <label>Maker (bps)<input name="maker" type="number" required min="0" max="10000" defaultValue={selectedGroup?.maker_fee_bps}/></label>
                        <label>Taker (bps)<input name="taker" type="number" required min="0" max="10000" defaultValue={selectedGroup?.taker_fee_bps}/></label>
                        <button className="btn primary">{t('customers.save')}</button>
                    </fieldset>
                </form>
            </Panel>
        </div>
    </div>;
}
