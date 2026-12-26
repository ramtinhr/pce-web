import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../../i18n';
import { Icon } from '../../shared/ui';
import { NAV } from './nav';

export function WorkspaceNav({ active }: { active: string }) {
    const { t } = useI18n();
    const group = NAV.find(g => g.items.some(item => item.href === active));
    const current = useRef<HTMLAnchorElement>(null);
    useEffect(() => {
        current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, [active, t]);
    if (!group) return null;
    return <nav className="workspace-nav" aria-label={t(group.label)}>
        <div className="workspace-group">{group.icon}{t(group.label)}</div>
        <div className="workspace-links">
            {group.items.map(item => <Link key={item.href} to={item.href}
                ref={item.href === active ? current : undefined}
                aria-current={item.href === active ? 'location' : undefined}>{t(item.label)}</Link>)}
        </div>
    </nav>;
}

export function PageFinder() {
    const { t } = useI18n();
    const dialog = useRef<HTMLDialogElement>(null);
    const input = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState('');
    const [index, setIndex] = useState(0);
    const results = NAV.flatMap(group => group.items.map(item => ({
        ...item, group: t(group.label), icon: group.icon, title: t(item.label),
    }))).filter(item => [item.title, item.group, item.href].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
    const selected = Math.min(index, results.length - 1);

    function open() {
        setQuery('');
        setIndex(0);
        dialog.current?.showModal();
        input.current?.focus();
    }
    useEffect(() => {
        function shortcut(e: KeyboardEvent) {
            if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== 'k' ||
                document.querySelector('dialog[open], [role="dialog"]')) return;
            e.preventDefault();
            open();
        }
        window.addEventListener('keydown', shortcut);
        return () => window.removeEventListener('keydown', shortcut);
    }, []);
    useEffect(() => {
        dialog.current?.querySelector('[data-selected]')?.scrollIntoView({ block: 'nearest' });
    }, [selected, query]);

    const search = <Icon size={17}><circle cx="10" cy="10" r="7" /><path d="m15 15 6 6" /></Icon>;
    return <>
        <button className="btn finder-trigger" aria-label={t('shell.find')} onClick={open}>
            {search}<span>{t('shell.find')}</span><kbd dir="ltr">⌘ / Ctrl K</kbd>
        </button>
        <dialog ref={dialog} className="finder" aria-label={t('shell.find')}
            onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
            <div className="finder-field">
                {search}
                <input ref={input} value={query} placeholder={t('shell.find')} aria-label={t('shell.find')}
                    onChange={e => { setQuery(e.target.value); setIndex(0); }}
                    onKeyDown={e => {
                        if (!results.length) return;
                        if (e.key === 'Enter') dialog.current?.querySelector<HTMLAnchorElement>('[data-selected]')?.click();
                        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                            e.preventDefault();
                            setIndex((selected + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
                        }
                    }} />
                <button className="btn" onClick={() => dialog.current?.close()}>{t('common.cancel')}</button>
            </div>
            <div className="finder-results">
                {!results.length && <p role="status">{t('shell.noPages')}</p>}
                {results.map((item, i) => <Link key={item.href} to={item.href}
                    data-selected={i === selected || undefined} onClick={() => dialog.current?.close()}>
                    {item.icon}{item.title}<small>{item.group}</small>
                </Link>)}
            </div>
        </dialog>
    </>;
}
