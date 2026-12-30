import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useI18n } from '../../../i18n';
import { request } from '../../../shared/api/client';
import { confirmDialog, Notice, Panel } from '../../../shared/ui';
import type { Access, Role } from '../../auth/api';
import { useAccess, type AdminRow } from '../api';

export const initialAccess: Access = { roles: [], keeper_site_ids: [], manager_site_ids: [] };
export const validAccess = (a: Access) =>
  a.roles.length > 0 &&
  a.roles.includes('warehouse_keeper') === a.keeper_site_ids.length > 0 &&
  a.roles.includes('warehouse_admin') === a.manager_site_ids.length > 0;

const warehouseRoles = ['warehouse_keeper', 'warehouse_admin'] as const;
const field = (role: (typeof warehouseRoles)[number]) =>
  role === 'warehouse_keeper' ? 'keeper_site_ids' : 'manager_site_ids';

export function AccessFields({ access, change, self = false }: { self?: boolean; access: Access; change: (v: Access) => void }) {
  const { t } = useI18n();
  const { data, error } = useQuery({
    queryKey: ['warehouse-sites'],
    queryFn: () => request<{ sites: { id: string; address: string }[] }>('/cash/sites'),
  });
  const active = warehouseRoles.filter((role) => access.roles.includes(role));
  function toggle(role: Role, checked: boolean) {
    const next = {
      ...access,
      roles: checked ? [...access.roles, role] : access.roles.filter((r) => r !== role),
    };
    if (!checked && role !== 'admin') next[field(role)] = [];
    change(next);
  }
  const box = { width: 17, height: 17, flexShrink: 0, accentColor: 'var(--accent)' };
  return (
    <div className="filter-field">
      <strong>{t('wh.access')}</strong>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {([...warehouseRoles, 'admin'] as const).map((role) => {
          const selected = access.roles.includes(role);
          return (
            <label
              key={role}
              style={{
                display: 'flex',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                padding: '10px 12px',
                border: '1px solid var(--border)',
                borderRadius: 10,
                cursor: 'pointer',
                background: selected ? 'var(--accent-soft)' : 'var(--surface)',
              }}
            >
              <input
                type="checkbox"
                style={box}
                disabled={self && role === 'admin'}
                checked={selected}
                onChange={(e) => toggle(role, e.target.checked)}
              />
              {t('wh.' + role)}
            </label>
          );
        })}
      </div>
      <small className="mt-sub">{t(self ? 'wh.selfHelp' : 'wh.explain')}</small>
      {active.length > 0 && (
        <fieldset
          style={{
            border: '1px solid var(--border)',
            borderRadius: 10,
            maxHeight: 240,
            overflow: 'auto',
            minWidth: 0,
          }}
        >
          <legend>{t('wh.scope')}</legend>
          {error && <Notice tone="red">{error.message}</Notice>}
          {data && !data.sites.length && t('cash.none')}
          <table style={{ width: '100%', fontSize: 13 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'start' }}>{t('cash.address')}</th>
                {active.map((role) => (
                  <th key={role} style={{ textAlign: 'center' }}>
                    {t('wh.' + role)} ({access[field(role)].length})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data?.sites.map((site) => (
                <tr key={site.id}>
                  <td style={{ whiteSpace: 'normal', padding: '10px 4px' }}>{site.address}</td>
                  {active.map((role) => {
                    const key = field(role),
                      ids = access[key];
                    return (
                      <td key={role} style={{ textAlign: 'center' }}>
                        <input
                          type="checkbox"
                          style={box}
                          aria-label={t('wh.' + role) + ' · ' + site.address}
                          checked={ids.includes(site.id)}
                          onChange={(e) =>
                            change({
                              ...access,
                              [key]: e.target.checked
                                ? [...ids, site.id]
                                : ids.filter((id) => id !== site.id),
                            })
                          }
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          {!validAccess(access) && <small className="mt-sub">{t('wh.choose')}</small>}
        </fieldset>
      )}
    </div>
  );
}
export function EditAccess({ row, close, done, self }: { self: boolean; row: AdminRow; close: () => void; done: () => void }) {
  const { t } = useI18n();
  const [access, set] = useState<Access>({
    roles: row.roles,
    keeper_site_ids: row.keeper_site_ids,
    manager_site_ids: row.manager_site_ids,
  });
  const mutation = useAccess();
  async function save() {
    if (
      await confirmDialog({
        title: t('wh.edit'),
        message: row.username + ' · ' + access.roles.map((role) => t('wh.' + role)).join(' · '),
        confirmLabel: t(self ? 'wh.saveSelf' : 'wh.save'),
        tone: 'danger',
      })
    )
      mutation.mutate({ id: row.id, access }, { onSuccess: () => self ? window.location.reload() : done() });
  }
  return (
    <Panel title={t('wh.edit') + ' · ' + row.username}>
      <div className="mt-form admins-form">
        <AccessFields self={self} access={access} change={set} />
        {mutation.error && <Notice tone="red">{mutation.error.message}</Notice>}
        <div className="mt-row">
          <button
            type="button"
            className="btn primary"
            disabled={!validAccess(access) || mutation.isPending}
            onClick={() => void save()}
          >
            {t(self ? 'wh.saveSelf' : 'wh.save')}
          </button>
          <button type="button" className="btn" onClick={close}>
            {t('common.cancel')}
          </button>
        </div>
      </div>
    </Panel>
  );
}
