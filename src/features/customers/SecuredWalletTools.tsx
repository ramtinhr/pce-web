import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import { confirmDialog, Notice, Panel } from '../../shared/ui';
import { userPath } from './api';

type SecuredWallets = {
    collateral: { asset: string; locked: string }[];
    credit: { asset: string; approved_limit: string }[];
    request: {
        id: string;
        status: 'pending' | 'approved';
        credit_asset: string;
        requested_credit: string;
        collateral_asset: string;
        proposed_collateral: string;
    } | null;
};

export function SecuredWalletTools({ id, busy, run }: {
    id: string;
    busy: boolean;
    run: (action: () => Promise<unknown>) => Promise<void>;
}) {
    const { t } = useI18n();
    const wallets = useLiveQuery({
        errorBanner: 'none',
        queryKey: ['customer', id, 'secured-credit'],
        queryFn: ({ signal }) => request<SecuredWallets>(`${userPath(id)}/secured-credit/wallets`, { signal }),
    });
    const agreement = wallets.data?.request;
    const action = agreement?.status === 'pending' ? 'approve' : 'close';

    async function change() {
        if (!agreement || busy) return;
        const confirmed = await confirmDialog({
            title: t(`securedCredit.${action}`),
            message: <>
                <p>{t(`securedCredit.${action}Detail`)}</p>
                <p>{t('securedCredit.credit')}{' '}<bdi>{agreement.requested_credit} {agreement.credit_asset}</bdi></p>
                <p>{t('securedCredit.collateral')}{' '}<bdi>{agreement.proposed_collateral} {agreement.collateral_asset}</bdi></p>
            </>,
            tone: 'warning',
            confirmLabel: t(`securedCredit.${action}`),
        });
        if (confirmed) await run(() => request(`/secured-credit/requests/${encodeURIComponent(agreement.id)}/${action}`, {
            method: 'POST',
            headers: { 'x-marketbot-intent': 'secured-credit' },
        }));
    }

    return <Panel title={t('securedCredit.title')}>
        {wallets.error && <Notice tone="red">{wallets.error.message}</Notice>}
        {!wallets.data && !wallets.error && <Notice>{t('customers.loading')}</Notice>}
        {wallets.data && <>
            <dl className="customer-facts">
                <dt>{t('securedCredit.collateralWallet')}</dt>
                <dd>{wallets.data.collateral.length ? wallets.data.collateral.map((item) =>
                    <div key={item.asset}><bdi>{item.locked} {item.asset}</bdi></div>,
                ) : t('securedCredit.noCollateral')}</dd>
                <dt>{t('securedCredit.creditWallet')}</dt>
                <dd>{wallets.data.credit.length ? wallets.data.credit.map((item) =>
                    <div key={item.asset}><bdi>{item.approved_limit} {item.asset}</bdi></div>,
                ) : t('securedCredit.noCredit')}</dd>
                {agreement?.status === 'pending' && <>
                    <dt>{t('securedCredit.requested')}</dt>
                    <dd><bdi>{agreement.requested_credit} {agreement.credit_asset}</bdi></dd>
                    <dt>{t('securedCredit.proposed')}</dt>
                    <dd><bdi>{agreement.proposed_collateral} {agreement.collateral_asset}</bdi></dd>
                </>}
            </dl>
            {agreement && <div className="customer-form">
                <div className="customer-actions">
                    <button className="btn primary" disabled={busy} onClick={() => void change()}>{t(`securedCredit.${action}`)}</button>
                </div>
            </div>}
        </>}
    </Panel>;
}
