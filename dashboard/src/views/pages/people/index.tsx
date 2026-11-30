import { getUiLanguage, tr } from '@/context/language/locale';
import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import useSWR from 'swr';
import { Button } from '@/components/ui/button';
import { Sheet, SheetFooter } from '@/components/ui/sheet';
import { AdminEditSheet } from '@/components/admin/admin-edit-sheet';
import { AdminList, AdminListActions } from '@/components/admin/admin-list';
import { AdminListFilter, AdminListToolbar } from '@/components/admin/admin-list-toolbar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { TableCell } from '@/components/ui/table';

type Kind = 'users' | 'employees';
type Status = 'active' | 'inactive';
type Person = {
  id: number;
  name: string;
  account: string;
  contact: string;
  department: string;
  position: string;
  status: Status;
  created_at: string;
};
type PeopleResult = { records: Person[]; total: number };

const pageSize = 20;
const statuses = { active: tr("启用"), inactive: tr("停用") } as const;
const dates = new Intl.DateTimeFormat(getUiLanguage(), {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(result?.error || tr("暂时无法处理，请重试。"));
  return result as T;
}

function PersonEditor({ person, kind, trigger, close, onSaved }: {
  person: Person | null; kind: Kind; trigger: HTMLElement; close: () => void; onSaved: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const employee = kind === 'employees';
  const title = employee ? tr(person ? '编辑员工' : '新增员工') : tr(person ? '编辑用户' : '新增用户');
  const fields: { key: 'name' | 'account' | 'contact' | 'department' | 'position'; label: string; limit: number; required?: boolean }[] = [
    { key: 'name', label: employee ? tr("姓名") : tr("昵称"), limit: 60, required: true },
    { key: 'account', label: tr("账号"), limit: 64, required: true },
    { key: 'contact', label: tr("联系方式"), limit: 254 },
  ];
  if (employee) fields.push({ key: 'department', label: tr("部门"), limit: 60 }, { key: 'position', label: tr("岗位"), limit: 60 });

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setPending(true);
    setError('');
    try {
      await request('/api/local-admin/' + kind + (person ? '/' + person.id : ''), {
        method: person ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      });
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : tr("保存失败。"));
      setPending(false);
    }
  }

  return (
    <Sheet open onOpenChange={(open) => { if (!open && !pending) close(); }}>
      <AdminEditSheet title={title} description={tr("填写账号资料和状态")} saving={pending} finalFocus={() => trigger}>
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={save}>
          <div className="grid flex-1 content-start gap-4 overflow-y-auto p-5">
          {fields.map((field) => (
            <div className="grid gap-2" key={field.key}>
              <Label htmlFor={'person-' + field.key}>{field.label}</Label>
              <Input id={'person-' + field.key} name={field.key} defaultValue={person?.[field.key]}
                required={field.required} maxLength={field.limit} disabled={pending} />
            </div>
          ))}
          <div className="grid gap-2">
            <Label htmlFor="person-status">{tr("状态")}</Label>
            <NativeSelect id="person-status" name="status" defaultValue={person?.status ?? 'active'} disabled={pending}>
              <NativeSelectOption value="active">{tr("启用")}</NativeSelectOption>
              <NativeSelectOption value="inactive">{tr("停用")}</NativeSelectOption>
            </NativeSelect>
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          </div>
          <SheetFooter className="flex flex-row justify-end gap-2 border-t px-5 py-3">
            <Button type="button" variant="outline" disabled={pending} onClick={close}>{tr("取消")}</Button>
            <Button type="submit" disabled={pending}>{pending ? tr("保存中…") : tr("保存")}</Button>
          </SheetFooter>
        </form>
      </AdminEditSheet>
    </Sheet>
  );
}

export default function PeoplePage({ kind }: { kind: Kind }) {
  const employee = kind === 'employees';
  const label = tr(employee ? '员工列表' : '用户列表');
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [editor, setEditor] = useState<{ person: Person | null; trigger: HTMLElement } | null>(null);
  const params = new URLSearchParams({ q: search, status, page: String(page) });
  const { data, error, isLoading, mutate } = useSWR<PeopleResult>('/api/local-admin/' + kind + '?' + params, request);
  const rows = data?.records ?? [];
  const columns = [
    { label: employee ? tr("姓名") : tr("昵称"), className: 'pl-4!' },
    { label: tr("账号") },
    { label: tr("联系方式") },
    ...(employee ? [{ label: tr("部门") }, { label: tr("岗位") }] : []),
    { label: tr("状态"), width: '100px' },
    { label: tr("创建时间"), width: '160px' },
    { label: tr("操作"), width: '84px', actions: true },
  ];

  function saved() {
    setPage(1);
    if (!editor?.person) {
      setQuery('');
      setSearch('');
      setStatus('');
    }
    setEditor(null);
    void mutate();
  }

  return (
    <section aria-label={tr(employee ? '员工管理' : '用户管理')}>
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <AdminListToolbar searchLabel={employee ? tr("搜索姓名、账号或部门") : tr("搜索昵称、账号或联系方式")}
            query={query} onQueryChange={setQuery} onSearch={() => { setSearch(query.trim()); setPage(1); }}
            paginationLabel={tr('{0}分页', [label])} page={page} size={pageSize} total={data?.total ?? 0}
            offset={(page - 1) * pageSize} visible={rows.length} disabled={isLoading} onPageChange={setPage}>
            <AdminListFilter label={tr("筛选状态")} allLabel={tr("全部状态")} value={status} options={statuses}
              onChange={(value) => { setStatus(value); setPage(1); }} />
          </AdminListToolbar>
        </div>
        <Button size="sm" className="rounded-[3px]" onClick={(event) => setEditor({ person: null, trigger: event.currentTarget })}>
          <Plus className="size-4" />{tr(employee ? '新增员工' : '新增用户')}
        </Button>
      </div>
      <AdminList label={label} columns={columns} rows={rows} rowKey={(person) => person.id}
        className={employee ? 'min-w-[840px]' : 'min-w-[660px]'}
        loading={isLoading} errorMessage={error?.message} onRetry={() => void mutate()} emptyMessage={tr(employee ? '暂无员工' : '暂无用户')}
        renderCells={(person) => (
          <>
            <TableCell className="truncate pl-4! font-medium" title={person.name}>{person.name}</TableCell>
            <TableCell className="truncate" title={person.account}>{person.account}</TableCell>
            <TableCell className="truncate" title={person.contact}>{person.contact || '—'}</TableCell>
            {employee && <>
              <TableCell className="truncate" title={person.department}>{person.department || '—'}</TableCell>
              <TableCell className="truncate" title={person.position}>{person.position || '—'}</TableCell>
            </>}
            <TableCell><span className="inline-flex items-center gap-1.5">
              <span aria-hidden="true" className={person.status === 'active' ? 'size-1.5 rounded-full bg-emerald-600' : 'size-1.5 rounded-full bg-muted-foreground'} />
              {statuses[person.status]}
            </span></TableCell>
            <TableCell className="text-muted-foreground">{dates.format(new Date(person.created_at))}</TableCell>
            <AdminListActions>
              <Button size="sm" variant="ghost" onClick={(event) => setEditor({ person, trigger: event.currentTarget })}>{tr("编辑")}</Button>
            </AdminListActions>
          </>
        )} />
      {editor && <PersonEditor person={editor.person} kind={kind} trigger={editor.trigger} close={() => setEditor(null)} onSaved={saved} />}
    </section>
  );
}
