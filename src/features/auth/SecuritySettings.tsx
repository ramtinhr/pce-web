import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { renderMessage, useI18n, type Message } from '../../i18n';
import { request } from '../../shared/api';
import { Field, LanguageToggle, Notice, Panel, ThemeToggle } from '../../shared/ui';

import { ChangeOwnPasswordForm } from '../admins/components/AdminForms';

export default function SecuritySettings() {
    const { t } = useI18n();
    const settings = useQuery({ queryKey: ['admin-security'], queryFn: () => request<{ available: boolean; enabled: boolean }>('/settings/security') });
    const [action, setAction] = useState<'setup' | 'enable' | 'disable' | null>(null);
    const [setupKey, setSetupKey] = useState('');
    const [password, setPassword] = useState('');
    const [code, setCode] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [passwordNotice, setPasswordNotice] = useState<Message | null>(null);

    function reset() {
        setAction(null);
        setPassword('');
        setCode('');
        setSetupKey('');
        setError('');
    }

    async function submit() {
        if (!action || busy) return;
        setBusy(true);
        setError('');
        try {
            if (action === 'setup') {
                const result = await request<{ setup_key: string }>('/settings/security/setup', { method: 'POST', body: { password } });
                setSetupKey(result.setup_key);
                setAction('enable');
            } else {
                await request('/settings/security/' + action, { method: 'POST', body: { password, code } });
                reset();
                await settings.refetch();
            }
        } catch (reason) {
            const message = (reason as Error).message;
            setError(message === 'authenticator_invalid' ? t('security.invalid') : message);
        } finally {
            setBusy(false);
        }
    }

    return <>
        <Panel title="Google Authenticator" hint={t('security.description')}>
            {settings.isPending && <p>{t('status.loading')}</p>}
            {settings.isError && <Notice tone="red">{settings.error.message}</Notice>}
            {settings.data && <p>{t(settings.data.enabled ? 'security.enabled' : 'security.disabled')}</p>}
            {settings.data && !settings.data.available && <p>{t('security.unavailable')}</p>}
            {settings.data?.available && !action && <button className="btn primary" onClick={() => setAction(settings.data.enabled ? 'disable' : 'setup')}>
                {t(settings.data.enabled ? 'security.disable' : 'security.setup')}
            </button>}
            {action && <form className="mt-form" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
                <Field id="security-password" label={t('security.password')}>
                    <input id="security-password" type="password" autoComplete="current-password" required
                        value={password} onChange={(event) => setPassword(event.target.value)} />
                </Field>
                {setupKey && <div>
                    <p>{t('security.instructions')}</p>
                    <code dir="ltr" style={{ overflowWrap: 'anywhere' }}>{setupKey}</code>
                </div>}
                {action !== 'setup' && <Field id="security-code" label={t('security.code')}>
                    <input id="security-code" dir="ltr" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required
                        value={code} onChange={(event) => setCode(event.target.value)} />
                </Field>}
                {error && <Notice tone="red">{error}</Notice>}
                <div className="mt-row">
                    <button className="btn primary" disabled={busy}>{t(action === 'disable' ? 'security.disable' : 'common.confirm')}</button>
                    <button className="btn" type="button" disabled={busy} onClick={reset}>{t('common.cancel')}</button>
                </div>
            </form>}
        </Panel>
        <div className="admins-grid">
            <div>
                {passwordNotice && <Notice tone="green">{renderMessage(passwordNotice)}</Notice>}
                <ChangeOwnPasswordForm onDone={setPasswordNotice} />
            </div>
            <Panel title={t('security.preferences')}>
                <div className="mt-form"><LanguageToggle /><ThemeToggle /></div>
            </Panel>
        </div>
    </>;
}
