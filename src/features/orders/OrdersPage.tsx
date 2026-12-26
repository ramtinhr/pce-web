import { useState } from 'react';
import { useI18n } from '../../i18n';
import { fmtNum } from '../../shared/lib';
import { DataTable, PageFooter, Panel, SelectField, ProviderRoute, StatusBadge, type Column } from '../../shared/ui';
import { useRecentOrders, type Order } from './api';

export default function OrdersPage() {
    const { t, format } = useI18n();
    const { data } = useRecentOrders();
    const orders = data?.orders;

    const [symbol, setSymbol] = useState('');
    const [status, setStatus] = useState('');
    const visible = orders?.filter(o => (!symbol || o.symbol === symbol) && (!status || (o.status || 'pending') === status));
    const options = (values: string[]) => [{ value: '', label: t('common.all') },
        ...Array.from(new Set(values.filter(Boolean))).sort().map(value => ({ value, label: value }))];

    const columns: Column<Order>[] = [
        { key: 'time', header: t('common.time'), cell: (o) => format.dateTime(o.created_at) },
        { key: 'route', header: t('common.buySell'), className: 'route-cell', cell: (o) => <ProviderRoute from={o.buy_provider} to={o.sell_provider} /> },
        { key: 'symbol', header: t('common.symbol'), cell: (o) => o.symbol },
        { key: 'buy', header: t('common.buyPrice'), cell: (o) => fmtNum(o.buy_price) },
        { key: 'sell', header: t('common.sellPrice'), cell: (o) => fmtNum(o.sell_price) },
        { key: 'amount', header: t('common.amount'), cell: (o) => fmtNum(o.amount) },
        {
            key: 'profit',
            header: t('orders.col.expectedProfit'),
            className: (o) => ((o.expected_profit || 0) >= 0 ? 'profit-positive' : 'profit-negative'),
            cell: (o) => <>{fmtNum(o.expected_profit)} <span className="fee-text">({format.percent(o.expected_profit_pct || 0, 2)})</span></>,
        },
        {
            key: 'status',
            header: t('common.status'),
            cell: (o) => {
                const status = o.status || 'pending';
                return <><StatusBadge tone={status}>{status}</StatusBadge>{o.simulated && <> <span className="fee-text">{t('common.sim')}</span></>}</>;
            },
        },
    ];

    return (
        <>
            <Panel title={t('orders.panel.title')} count={visible?.length} hint={t('orders.panel.hint')}>
                <div className="filters">
                    <SelectField id="order-symbol" label={t('common.symbol')} value={symbol} onChange={setSymbol}
                        options={options([symbol, ...(orders ?? []).map(o => o.symbol)])} />
                    <SelectField id="order-status" label={t('common.status')} value={status} onChange={setStatus}
                        options={options([status, ...(orders ?? []).map(o => o.status || 'pending')])} />
                    <button className="btn" disabled={!symbol && !status} onClick={() => { setStatus(''); setSymbol(''); }}>{t('common.reset')}</button>
                </div>
                <DataTable className="recent-orders" columns={columns} rows={visible} rowKey={(o, i) => o.id ?? i}
                           loading={t('orders.loading')} empty={{ text: t(symbol || status ? 'ops.empty' : 'orders.empty') }} />
            </Panel>
            <PageFooter>{t('orders.footer')}</PageFooter>
        </>
    );
}
