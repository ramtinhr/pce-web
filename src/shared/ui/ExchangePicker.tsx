import { useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { providerColor, providerLabel } from '../lib';
import { Icon } from './icons';

interface Props {
    codes: string[];
    /** Null explicitly means all, including exchanges added later. */
    selection: ReadonlySet<string> | null;
    onApply: (next: Set<string> | null) => void;
    paused?: string[];
}

export function ExchangePicker({ codes, selection, onApply, paused = [] }: Props) {
    const { t, format } = useI18n();
    const dialog = useRef<HTMLDialogElement>(null);
    const title = useId();
    const [query, setQuery] = useState('');
    const [draft, setDraft] = useState<Set<string> | null>(null);
    const checked = draft ?? new Set(codes);
    const selected = selection ? [...selection] : codes;
    const visible = codes.filter(code => code.toLowerCase().includes(query.trim().toLowerCase()));
    const missing = [...checked].filter(code => !codes.includes(code));
    const valid = checked.size > 0 && !missing.length;
    const count = (n: number) => t('manual.venues.selected', { count: format.number(n) });

    function toggle(code: string) {
        const next = new Set(checked);
        if (!next.delete(code)) next.add(code);
        setDraft(next);
    }

    return <div className="exchange-picker">
        <button type="button" className="exchange-trigger" aria-haspopup="dialog" disabled={!codes.length}
            onClick={() => {
                setQuery('');
                setDraft(selection ? new Set(selection) : null);
                dialog.current?.showModal();
            }}>
            <span className="exchange-caption">
                <strong>{!codes.length ? t('stats.noProviders') : selection ? count(selected.length) : t('exchange.all')}</strong>
                {!!selected.length && <span dir="ltr">{selected.map(providerLabel).join(' · ')}</span>}
                {paused.some(code => selected.includes(code)) && <small>{t('manual.venues.ordersPaused')} · {paused.filter(code => selected.includes(code)).map(providerLabel).join(', ')}</small>}
            </span>
            <Icon size={18}><path d="m6 9 6 6 6-6" /></Icon>
        </button>
        <dialog ref={dialog} aria-labelledby={title} className="exchange-dialog"
            onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
            <div className="exchange-content">
                <h2 id={title}>{t('manual.venues')}</h2>
                <input type="search" autoFocus autoComplete="off" placeholder={t('exchange.search')}
                    aria-label={t('exchange.search')} value={query} onChange={e => setQuery(e.target.value)} />
                <div className="exchange-tools">
                    <button type="button" onClick={() => { setDraft(null); setQuery(''); }}>{t('exchange.all')}</button>
                    <button type="button" onClick={() => setDraft(new Set())}>{t('exchange.clear')}</button>
                    <span aria-live="polite">{count(checked.size)}</span>
                </div>
                <div className="exchange-list">
                    {missing.map(code => <button key={code} type="button" onClick={() => toggle(code)}>
                        {t('exchange.remove')} · {providerLabel(code)} ×
                    </button>)}
                    {!visible.length && <p>{t('exchange.empty')}</p>}
                    {visible.map(code => <div key={code} className="exchange-row">
                        <label>
                            <input type="checkbox" checked={checked.has(code)} onChange={() => toggle(code)} />
                            <i style={{ background: providerColor(code) }} />
                            <bdi>{providerLabel(code)}</bdi>
                            {paused.includes(code) && <small>{t('manual.venues.ordersPaused')}</small>}
                        </label>
                        <button type="button" aria-label={t('exchange.onlyName', { name: providerLabel(code) })}
                            onClick={() => setDraft(new Set([code]))}>{t('exchange.only')}</button>
                    </div>)}
                </div>
                <footer>
                    <button type="button" className="btn" onClick={() => dialog.current?.close()}>{t('common.cancel')}</button>
                    <button type="button" className="btn primary" disabled={!valid} onClick={() => {
                        dialog.current?.close();
                        onApply(draft);
                    }}>{t('common.apply')}</button>
                </footer>
            </div>
        </dialog>
    </div>;
}
