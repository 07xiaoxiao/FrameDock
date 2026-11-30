import { tr } from '@/context/language/locale';
import { useState } from 'react';
import { toast } from 'sonner';
import { useRevalidator } from 'react-router';
import useSWR from 'swr';
import { AdminList, AdminListActions } from '@/components/admin/admin-list';
import { MuseActionDialog } from '@/components/admin/muse-action-dialog';
import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { museRequest } from '@/lib/muse-admin';
import { roleSettingsEndpoint as endpoint, type Role } from '@/lib/role-permissions';
import { RoleEditSheet } from './role-edit-sheet';

const getRoles = (url: string) => museRequest<{ roles: Role[] }>(url);

const columns = [
  { label: tr("角色名称"), width: '22%', className: 'pl-4!' },
  { label: tr("角色标识"), width: '16%' },
  { label: tr("说明") },
  { label: tr("状态"), width: '100px' },
  { label: tr("操作"), width: '144px', actions: true },
];

export default function RolesPage() {
  const { data, error, isLoading, mutate } = useSWR(endpoint, getRoles);
  const { revalidate } = useRevalidator();
  const [editing, setEditing] = useState<{ role: Role; trigger: HTMLElement }>();
  const [toggling, setToggling] = useState<Role>();
  const nextStatus = toggling?.enabled ? tr("禁用") : tr("启用");

  async function update(role: Role, changes: Partial<Pick<Role, 'name' | 'description' | 'enabled' | 'permissions'>>) {
    const { role: saved } = await museRequest<{ role: Role }>(endpoint + '/' + role.code, 'PATCH', changes);
    await mutate((previous) => ({
      roles: (previous?.roles ?? []).map((record) => record.code === saved.code ? saved : record),
    }), { revalidate: true, throwOnError: false });
    if (role.code === 'admin') await revalidate();
  }

  return (
    <section aria-label={tr("角色管理")}>
      <AdminList label={tr("角色列表")} columns={columns} rows={data?.roles ?? []}
        className="min-w-[640px]" loading={isLoading} errorMessage={error?.message} onRetry={() => void mutate()}
        rowKey={(record) => record.code} emptyMessage={tr("暂无角色")}
        renderCells={(role) => (
          <>
            <TableCell className="pl-4! font-medium">{tr(role.name)}</TableCell>
            <TableCell className="font-mono text-muted-foreground">{role.code}</TableCell>
            <TableCell className="whitespace-normal break-words text-muted-foreground">{tr(role.description) || '—'}</TableCell>
            <TableCell><span className="inline-flex items-center gap-2">
              <span aria-hidden="true" className={`size-1.5 rounded-full ${role.enabled ? 'bg-green-600' : 'bg-muted-foreground'}`} />
              {role.enabled ? tr("已启用") : tr("已禁用")}
            </span></TableCell>
            <AdminListActions>
              <Button type="button" variant="ghost" size="sm" className="rounded-none"
                aria-label={tr('编辑{0}', [tr(role.name)])} onClick={(event) => setEditing({ role, trigger: event.currentTarget })}>{tr("编辑")}</Button>
              <Button type="button" variant="ghost" size="sm" className="rounded-none"
                aria-label={tr(role.enabled ? '禁用{0}' : '启用{0}', [tr(role.name)])}
                onClick={() => setToggling(role)}>{role.enabled ? tr("禁用") : tr("启用")}</Button>
            </AdminListActions>
          </>
        )}
      />
      {editing && <RoleEditSheet role={editing.role} trigger={editing.trigger} close={() => setEditing(undefined)}
        onSave={async (changes) => { await update(editing.role, changes); toast.success(tr("角色已更新")); }} />}
      {toggling && <MuseActionDialog title={tr(toggling.enabled ? '禁用角色' : '启用角色')}
        description={tr(toggling.enabled ? '确认禁用「{0}」角色？' : '确认启用「{0}」角色？', [tr(toggling.name)])}
        button={nextStatus} destructive={toggling.enabled}
        close={() => setToggling(undefined)} action={async () => {
          await update(toggling, { enabled: !toggling.enabled });
          toast.success(tr(toggling.enabled ? '角色已禁用' : '角色已启用'));
        }} />}
    </section>
  );
}
