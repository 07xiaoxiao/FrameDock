import { tr } from '@/context/language/locale';
import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { AdminList } from '@/components/admin/admin-list';
import { AdminListFilter, AdminListToolbar } from '@/components/admin/admin-list-toolbar';
import { MuseActionDialog } from '@/components/admin/muse-action-dialog';
import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { formatAdminTime, museAdmin, museRequest, museService } from '@/lib/muse-admin';

const endpoint = museAdmin + '/tasks';
type Task = {
  id: string; kind: string; prompt: string; status: string; account?: string; attempt?: number; progress?: number;
  created_at: number; updated_at?: number; error?: string; generation_elapsed?: number; queue_elapsed?: number;
  result?: { url?: string; filename?: string } | null;
};
const states: Record<string, string> = {
  queued: tr("排队中"), processing: tr("处理中"), succeeded: tr("已完成"), completed: tr("已完成"), failed: tr("失败"),
};
const columns = [
  { label: tr("任务 ID"), width: '21%' }, { label: tr("类型"), width: '7%' }, { label: tr("提示词"), width: '19%' },
  { label: tr("状态"), width: '9%' }, { label: tr("耗时"), width: '8%' }, { label: tr("创建时间"), width: '16%' },
  { label: tr("结果") }, { label: tr("操作"), width: '72px', actions: true },
];
const pageSize = 20;
const getTasks = (url: string) => museRequest<{ tasks: Task[] }>(url);

function resultLink(task: Task) {
  if (task.result?.filename) return museService + '/v1/media/' + encodeURIComponent(task.result.filename);
  try {
    const url = new URL(task.result?.url ?? '', museService);
    if (url.pathname.startsWith('/v1/media/')) return museService + url.pathname;
  } catch { /* Old records can contain malformed result URLs. */ }
  return undefined;
}

export default function TasksPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [remove, setRemove] = useState<Task | 'all'>();
  const { data, error, isLoading, mutate } = useSWR(endpoint + '?limit=200', getTasks, { refreshInterval: 5000 });
  const filtered = (data?.tasks ?? []).filter((task) => (!status || task.status === status ||
    (status === 'succeeded' && task.status === 'completed')) &&
    [task.id, task.prompt, task.account].some((value) => value?.toLowerCase().includes(query.trim().toLowerCase())));
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const offset = (currentPage - 1) * pageSize;
  const rows = filtered.slice(offset, offset + pageSize);
  const statusOptions = { queued: tr("排队中"), processing: tr("处理中"), succeeded: tr("已完成"), failed: tr("失败") };
  return (
    <section aria-label={tr("任务记录")}>
      <AdminListToolbar searchLabel={tr("搜索任务 ID、提示词或账号")} query={query} onQueryChange={(v) => { setQuery(v); setPage(1); }}
        paginationLabel={tr("任务记录分页")} size={pageSize} total={filtered.length} offset={offset} visible={rows.length}
        page={currentPage} onPageChange={setPage} actions={<div className="flex gap-2">
          <Button variant="outline" size="sm" className="rounded-none" onClick={() => void mutate()}><RefreshCw />{tr("刷新")}</Button>
          <Button variant="outline" size="sm" className="rounded-none" disabled={!data?.tasks.length || Boolean(error)}
            onClick={() => setRemove('all')}>{tr("清空记录")}</Button>
        </div>}>
        <AdminListFilter label={tr("筛选任务状态")} allLabel={tr("全部状态")} value={status} options={statusOptions}
          onChange={(v) => { setStatus(v); setPage(1); }} />
      </AdminListToolbar>
      <AdminList label={tr("生成任务列表")} columns={columns} rows={rows} rowKey={(task) => task.id}
        className="min-w-[1000px]" loading={isLoading} errorMessage={error?.message} onRetry={() => void mutate()}
        emptyMessage={query || status ? tr("没有符合条件的任务") : tr("暂无生成任务")}
        renderCells={(task) => {
          const url = resultLink(task);
          const elapsed = task.generation_elapsed ?? (task.updated_at != null ? Math.max(0, task.updated_at - task.created_at) : undefined);
          return <>
            <TableCell className="truncate font-mono text-xs" title={task.id}>{task.id}
              {task.account && <small className="block text-muted-foreground">{task.account} · #{task.attempt ?? 1}</small>}
            </TableCell>
            <TableCell>{task.kind === 'video' ? tr("视频") : tr("图片")}</TableCell>
            <TableCell className="truncate" title={task.prompt}>{task.prompt}</TableCell>
            <TableCell>{states[task.status] ?? task.status}
              {task.status === 'processing' && task.progress != null && <small className="block text-muted-foreground">{task.progress}%</small>}
            </TableCell>
            <TableCell className="tabular-nums" title={task.queue_elapsed != null ? tr("排队 ") + Math.round(task.queue_elapsed) + tr(" 秒") : undefined}>
              {elapsed == null ? '—' : Math.round(elapsed) + tr(" 秒")}
            </TableCell>
            <TableCell>{formatAdminTime(task.created_at)}</TableCell>
            <TableCell className="truncate" title={task.error}>{url ? <a className="underline underline-offset-2" href={url} target="_blank" rel="noreferrer">{tr("查看结果")}</a> : (task.error || '—')}</TableCell>
            <TableCell><Button variant="ghost" size="sm" onClick={() => setRemove(task)}>{tr("删除")}</Button></TableCell>
          </>;
        }} />
      {remove && <MuseActionDialog title={remove === 'all' ? tr("清空任务记录") : tr("删除任务记录")}
        description={remove === 'all' ? tr("清空服务中的全部生成任务记录，此操作不可撤销。") : tr("删除任务 ") + remove.id + tr(" 的记录。")}
        close={() => setRemove(undefined)} destructive action={async () => {
          if (remove === 'all') {
            const result = await museRequest<{ removed: number }>(endpoint + '/clear', 'POST', { keep: 0 });
            toast.success(tr("已清空 {0} 条任务记录", [result.removed]));
          } else {
            await museRequest(endpoint + '/' + remove.id, 'DELETE');
            toast.success(tr("已删除任务记录"));
          }
          await mutate();
        }} />}
    </section>
  );
}
