import { getUiLanguage, tr } from '@/context/language/locale';
import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import useSWR from 'swr';
import { AdminList, AdminListActions } from '@/components/admin/admin-list';
import { AdminListFilter, AdminListToolbar } from '@/components/admin/admin-list-toolbar';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { TableCell } from '@/components/ui/table';

import './keys.css';

const endpoint = '/api/local-admin/client-keys';
const models = ['muse-spark', 'muse-image', 'muse-video'] as const;
type ClientKey = {
  id: string;
  label: string;
  suffix: string;
  enabled: boolean;
  last_used: number | null;
  usage: Record<(typeof models)[number], number>;
};

const columns = [
  { label: tr("名称"), width: '16%', className: 'pl-4!' },
  { label: 'API Key', width: '16%' },
  { label: tr("状态"), width: '10%' },
  ...models.map((model) => ({ label: model, width: '10%', className: 'key-model-cell' })),
  { label: tr("最近调用"), width: '15%' },
  { label: tr("操作"), actions: true },
];
const statusOptions = { enabled: tr("启用"), disabled: tr("停用") };
const pageSize = 20;
const dates = new Intl.DateTimeFormat(getUiLanguage(), {
  month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const numbers = new Intl.NumberFormat(getUiLanguage());

async function keyRequest<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    const reason: unknown = data?.error ?? data?.detail;
    throw new Error(typeof reason === 'string' ? reason : tr("暂时无法处理 Key，请重试。"));
  }
  return data as T;
}

function GenerateKeyDialog({ trigger, close, created }: { trigger: HTMLElement; close: () => void; created: () => void }) {
  const [pending, setPending] = useState(false);
  const [plainKey, setPlainKey] = useState('');
  const [error, setError] = useState('');
  const [copyMessage, setCopyMessage] = useState('');

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const label = String(new FormData(event.currentTarget).get('label') ?? '').trim();
    if (!label) {
      setError(tr("请输入 Key 名称。"));
      return;
    }
    setPending(true);
    setError('');
    try {
      const result = await keyRequest<{ key: string }>(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ label }),
      });
      setPlainKey(result.key);
      created();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : tr("生成 Key 失败。"));
    } finally {
      setPending(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(plainKey);
      setCopyMessage(tr("已复制"));
    } catch {
      setCopyMessage(tr("请手动复制"));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !pending) close(); }}>
      <DialogContent className="generate-key-dialog" overlayClassName="generate-key-backdrop"
        showCloseButton={false} finalFocus={() => trigger}>
        <DialogHeader>
          <DialogTitle>{plainKey ? tr("Key 已生成") : tr("生成 Key")}</DialogTitle>
          <DialogDescription className={plainKey ? undefined : 'sr-only'}>
            {plainKey ? tr("完整 Key 只在这里显示一次，请复制保存。") : tr("为客户端生成独立的 API Key")}
          </DialogDescription>
        </DialogHeader>
        {plainKey ? (
          <>
            <div className="generate-key-fields">
              <code className="generated-key-value">{plainKey}</code>
              <span className="text-xs text-muted-foreground" role="status">{copyMessage}</span>
            </div>
            <DialogFooter>
              <DialogClose render={<Button variant="outline" />}>{tr("完成")}</DialogClose>
              <Button type="button" onClick={() => void copy()}>{tr("复制 Key")}</Button>
            </DialogFooter>
          </>
        ) : (
          <form onSubmit={generate} autoComplete="off">
            <div className="generate-key-fields">
              <Label htmlFor="client-key-name">{tr("Key 名称")}</Label>
              <Input id="client-key-name" name="label" maxLength={64} placeholder={tr("输入客户端或用途名称")} required disabled={pending} />
              {error && <p className="text-sm text-destructive" role="alert">{error}</p>}
            </div>
            <DialogFooter>
              <DialogClose render={<Button type="button" variant="outline" disabled={pending} />}>{tr("取消")}</DialogClose>
              <Button type="submit" disabled={pending}>{pending ? tr("生成中…") : tr("生成 Key")}</Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function KeysPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [pendingKey, setPendingKey] = useState('');
  const [actionError, setActionError] = useState('');
  const { data, error, isLoading, mutate } = useSWR<{ keys: ClientKey[] }>(endpoint, keyRequest, { refreshInterval: 5000 });
  const keys = data?.keys ?? [];
  const needle = query.trim().toLowerCase();
  const filtered = keys.filter((key) => key.label.toLowerCase().includes(needle)
    && (!status || key.enabled === (status === 'enabled')));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const offset = (currentPage - 1) * pageSize;
  const rows = filtered.slice(offset, offset + pageSize);

  async function setEnabled(key: ClientKey) {
    if (pendingKey) return;
    setPendingKey(key.id);
    setActionError('');
    try {
      await keyRequest<ClientKey>(endpoint + '/' + key.id, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: !key.enabled }),
      });
      await mutate();
    } catch (failure) {
      setActionError(failure instanceof Error ? failure.message : tr("更新 Key 状态失败。"));
    } finally {
      setPendingKey('');
    }
  }

  return (
    <section aria-label={tr("Key 管理")} className="client-keys-page">
      <div className="client-keys-toolbar flex flex-wrap justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <AdminListToolbar searchLabel={tr("搜索 Key 名称")} query={query}
            onQueryChange={(value) => { setQuery(value); setPage(1); }}
            paginationLabel={tr("Key 列表分页")} page={currentPage} size={pageSize} total={filtered.length}
            offset={offset} visible={rows.length} onPageChange={setPage}>
            <AdminListFilter label={tr("筛选 Key 状态")} allLabel={tr("全部状态")} value={status} options={statusOptions}
              onChange={(value) => { setStatus(value); setPage(1); }} />
          </AdminListToolbar>
        </div>
        <Button size="sm" onClick={(event) => setTrigger(event.currentTarget)}><Plus className="size-4" />{tr("生成 Key")}</Button>
      </div>
      {actionError && <p className="mb-3 text-sm text-destructive" role="alert">{actionError}</p>}
      <AdminList label={tr("客户端 API Key 列表")} columns={columns}
        columnGroup={{ label: tr("按模型调用次数"), start: 3, count: models.length, title: tr("成功响应和已受理的生成请求计数，任务查询不计。") }}
        className="min-w-[820px]" rows={rows} rowKey={(key) => key.id} loading={isLoading}
        errorMessage={error?.message} onRetry={() => void mutate()}
        emptyMessage={keys.length ? tr("没有符合条件的 Key") : tr("暂无客户端 Key")}
        renderCells={(key) => (
          <>
            <TableCell className="truncate pl-4! font-medium" title={key.label}>{key.label}</TableCell>
            <TableCell className="font-mono" aria-label={tr("Key 尾号 ") + key.suffix}>•••• {key.suffix}</TableCell>
            <TableCell><span className="inline-flex items-center gap-2">
              <span className="key-status-dot" data-enabled={key.enabled} aria-hidden="true" />
              {key.enabled ? tr("启用") : tr("停用")}
            </span></TableCell>
            {models.map((model) => <TableCell key={model} className="key-model-cell tabular-nums">{numbers.format(key.usage[model])}</TableCell>)}
            <TableCell className="text-muted-foreground">{key.last_used ? dates.format(key.last_used * 1000) : '—'}</TableCell>
            <AdminListActions>
              <Button type="button" variant="ghost" size="sm" disabled={Boolean(pendingKey)}
                aria-label={(key.enabled ? tr("停用 ") : tr("启用 ")) + key.label} onClick={() => void setEnabled(key)}>
                {pendingKey === key.id ? tr("处理中…") : key.enabled ? tr("停用") : tr("启用")}
              </Button>
            </AdminListActions>
          </>
        )} />
      {trigger && <GenerateKeyDialog trigger={trigger} close={() => setTrigger(null)} created={() => {
        setQuery('');
        setStatus('');
        setPage(1);
        void mutate();
      }} />}
    </section>
  );
}
