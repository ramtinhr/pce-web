import { useEffect, useId, useRef, useState } from 'react';
import { useI18n } from '../../i18n';
import { request } from '../../shared/api/client';
import { useLiveQuery } from '../../shared/hooks/useLiveQuery';
import './referral-user-picker.css';

export type ReferralUser = {
    id: string;
    display_name: string;
    username: string;
    phone: string | null;
};

function normalizeSearch(value: string) {
    const ascii = value.trim().replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
    const compact = ascii.replace(/[\s()-]/g, '');
    const mobile = /^(?:0|\+98|0098)(9\d{2,9})$/.exec(compact);
    // Search the shared subscriber digits regardless of the stored country prefix.
    return mobile?.[1] ?? ascii;
}

export function ReferralUserPicker({ value, onChange, disabled }: {
    value: ReferralUser | null;
    onChange: (user: ReferralUser | null) => void;
    disabled: boolean;
}) {
    const { t } = useI18n();
    const id = useId();
    const input = useRef<HTMLInputElement>(null);
    const [text, setText] = useState('');
    const [query, setQuery] = useState('');
    const [open, setOpen] = useState(false);
    const [highlight, setHighlight] = useState(-1);
    const search = normalizeSearch(text);
    const expanded = open && !disabled && !value;
    useEffect(() => {
        const timer = setTimeout(() => setQuery(search), search ? 240 : 0);
        return () => clearTimeout(timer);
    }, [search]);

    const users = useLiveQuery({
        errorBanner: 'none',
        queryKey: ['referral-users', query],
        enabled: expanded && query === search,
        queryFn: ({ signal }) => request<{ users: ReferralUser[]; total: number }>('/users', {
            params: { q: query, limit: 20 }, signal,
        }),
    });
    const results = query === search ? (users.data?.users ?? []) : [];
    const loading = query !== search || users.isPending;
    const active = highlight >= 0 && highlight < results.length ? highlight : -1;
    useEffect(() => {
        if (active >= 0 && expanded) {
            document.getElementById(`${id}-option-${active}`)?.scrollIntoView?.({ block: 'nearest' });
        }
    }, [active, expanded, id]);

    function select(user: ReferralUser) {
        onChange(user);
        setText('');
        setOpen(false);
        setHighlight(-1);
    }

    return <div className="referral-user-picker">
        <label htmlFor={id}>{t('customers.customer')}</label>
        <div className="referral-user-input">
            <input id={id} ref={input} role="combobox" aria-autocomplete="list"
                aria-expanded={expanded} aria-controls={expanded ? `${id}-results` : undefined}
                aria-activedescendant={expanded && active >= 0 ? `${id}-option-${active}` : undefined}
                autoComplete="off" maxLength={100} disabled={disabled}
                placeholder={t('customers.searchHint')}
                value={value ? (value.display_name || value.username) : text}
                onFocus={() => setOpen(true)}
                onClick={() => setOpen(true)}
                onBlur={() => { setOpen(false); setHighlight(-1); }}
                onChange={(event) => {
                    if (value) onChange(null);
                    setText(event.target.value);
                    setOpen(true);
                    setHighlight(-1);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'Escape' && expanded) {
                        event.preventDefault();
                        setOpen(false);
                        setHighlight(-1);
                    } else if (['ArrowDown', 'ArrowUp'].includes(event.key) && !value) {
                        event.preventDefault();
                        setOpen(true);
                        if (!results.length) return;
                        const step = event.key === 'ArrowDown' ? 1 : -1;
                        setHighlight(active < 0 ? (step === 1 ? 0 : results.length - 1) :
                            (active + step + results.length) % results.length);
                    } else if (event.key === 'Enter' && !value) {
                        event.preventDefault();
                        if (expanded && active >= 0) select(results[active]);
                        else setOpen(true);
                    }
                }}
            />
            {value && <button className="btn" type="button" disabled={disabled} onClick={() => {
                onChange(null);
                setText('');
                input.current?.focus();
                setOpen(true);
            }}>{t('referrals.changeUser')}</button>}
        </div>
        {value && <small className="referral-user-detail" dir="ltr">@{value.username}{value.phone ? ` · ${value.phone}` : ''}</small>}
        {expanded && <div className="referral-user-menu">
            {loading ? <p role="status">{t('customers.loading')}</p> :
                users.error ? <p role="alert">{t('referrals.userSearchFailed')}</p> :
                results.length === 0 ? <p role="status">{t('customers.empty')}</p> : null}
            <ul id={`${id}-results`} role="listbox" aria-label={t('customers.search')} aria-busy={loading}>
                {results.map((user, index) => <li key={user.id} id={`${id}-option-${index}`} role="option"
                    aria-selected={index === active} onPointerDown={(event) => event.preventDefault()}
                    onPointerMove={() => setHighlight(index)} onClick={() => select(user)}>
                    <strong>{user.display_name || user.username}</strong>
                    <small dir="ltr">@{user.username}{user.phone ? ` · ${user.phone}` : ''}</small>
                </li>)}
            </ul>
            {!loading && (users.data?.total ?? 0) > results.length &&
                <p className="referral-user-refine">{t('referrals.refineUserSearch')}</p>}
        </div>}
    </div>;
}
