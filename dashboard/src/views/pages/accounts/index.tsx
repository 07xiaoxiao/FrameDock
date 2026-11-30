import { getUiLanguage, tr } from '@/context/language/locale';
import { useEffect, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, CircleX, Plus } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { AdminList } from '@/components/admin/admin-list';
import { AdminListFilter, AdminListToolbar } from '@/components/admin/admin-list-toolbar';
import { Button } from '@/components/ui/button';
import { TableCell } from '@/components/ui/table';
import { museAdmin, museRequest } from '@/lib/muse-admin';
import { ImportAccountDialog, museAccountsEndpoint, museLoginActive, museLoginEndpoint, requestMuseLogin } from './import-account-dialog';
import { AccountActionDialog, AccountActionMenu, AccountQuotaDialog, type AccountAction, type AccountQuota } from './account-actions';
import './accounts.css';

type Account = {
  id: string;
  label: string;
  meta_email?: string;
  remark?: string;
  enabled: boolean;
  ok: boolean | null;
  checking?: boolean;
  created_at?: number;
  last_imported_at?: number;
  last_used?: number | null;
  quota?: AccountQuota | null;
  proxy?: { server?: string; username?: string } | null;
};

const pageSize = 20;
const statusLabels = { healthy: tr("可用"), pending: tr("待检测"), error: tr("异常"), disabled: tr("已停用") };
const summaryCards = [
  { state: 'healthy', label: tr("可用账号"), icon: CircleCheck },
  { state: 'pending', label: tr("待检测"), icon: CircleAlert },
  { state: 'error', label: tr("异常账号"), icon: CircleX },
] as const;
const displayStates = ['healthy', 'pending', 'error', 'disabled'] as const;
const columns = [
  { label: tr("账号名称"), width: '20%', className: 'pl-4!' }, { label: tr("额度"), width: '15%' },
  { label: tr("是否启用"), width: '9%' }, { label: tr("是否可用"), width: '9%' },
  { label: tr("最后使用时间"), width: '14%' }, { label: tr("最后导入时间"), width: '14%' },
  { label: tr("备注") }, { label: tr("操作"), width: '65px', actions: true },
];
const dates = new Intl.DateTimeFormat(getUiLanguage(), {
  year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const numbers = new Intl.NumberFormat(getUiLanguage());

function accountEmail(account: Account) {
  return account.meta_email || (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(account.label) ? account.label : '');
}

function accountStatus(account: Account): keyof typeof statusLabels {
  if (!account.enabled) return 'disabled';
  if (account.ok === true) return 'healthy';
  return account.ok === false ? 'error' : 'pending';
}

function formatTime(value?: number | null) {
  return value && Number.isFinite(value) ? dates.format(value * 1000) : '—';
}

async function getAccounts(url: string): Promise<{ accounts: Account[] }> {
  const response = await fetch(url);
  if (!response.ok) throw new Error(response.status === 401 ? tr("会话已过期，请重新登录。") : tr("无法读取 Muse 账号，请检查本机服务。"));
  return response.json();
}

export default function AccountsPage() {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [trigger, setTrigger] = useState<HTMLElement | null>(null);
  const [action, setAction] = useState<{ name: AccountAction; account?: Account }>();
  const [quotaRefreshes, setQuotaRefreshes] = useState<Record<string, { pending: boolean; error?: string }>>({});
  const quotaInFlight = useRef(new Set<string>());
  const { data, error, isLoading, mutate } = useSWR(museAccountsEndpoint, getAccounts, {
    refreshInterval: (latest) => latest?.accounts.some((account) => account.checking) ? 2000 : 0,
  });
  const { data: browserLogin, mutate: updateBrowserLogin } = useSWR(museLoginEndpoint, requestMuseLogin, {
    refreshInterval: (state) => museLoginActive(state) ? 1000 : 0,
    refreshWhenHidden: true,
  });
  const browserWasActive = useRef(false);
  useEffect(() => {
    if (browserWasActive.current && browserLogin?.state === 'success') {
      toast.success(browserLogin.message);
      void mutate();
    }
    browserWasActive.current = museLoginActive(browserLogin);
  }, [browserLogin, mutate]);
  const accounts = data?.accounts ?? [];
  const quotaDialogAccount = action?.name === 'quota' && accounts.find((account) => account.id === action.account?.id);
  async function refreshQuota(account: Account) {
    const { id } = account;
    if (quotaInFlight.current.has(id)) return;
    quotaInFlight.current.add(id);
    setQuotaRefreshes((state) => ({ ...state, [id]: { pending: true } }));
    try {
      const quota = await museRequest<AccountQuota>(`${museAdmin}/accounts/${encodeURIComponent(id)}/quota`, 'POST');
      await mutate((current) => current && ({ ...current, accounts: current.accounts.map((item) =>
        item.id === id ? { ...item, quota } : item,
      ) }), { revalidate: false });
      setQuotaRefreshes((state) => ({ ...state, [id]: { pending: false } }));
    } catch (failure) {
      const error = failure instanceof Error ? failure.message : tr("额度查询失败。");
      setQuotaRefreshes((state) => ({ ...state, [id]: { pending: false, error } }));
      toast.error(error);
      void mutate();
    } finally {
      quotaInFlight.current.delete(id);
    }
  }
  const search = query.trim().toLowerCase();
  const filtered = accounts.filter((account) =>
    (!status || accountStatus(account) === status) &&
    (accountEmail(account).toLowerCase().includes(search) || (account.remark ?? '').toLowerCase().includes(search)),
  );
  const currentPage = Math.min(page, Math.max(1, Math.ceil(filtered.length / pageSize)));
  const offset = (currentPage - 1) * pageSize;
  const rows = filtered.slice(offset, offset + pageSize);
  const counts = { healthy: 0, pending: 0, error: 0, disabled: 0 };
  for (const account of accounts) counts[accountStatus(account)]++;
  const breakdown = displayStates.filter((state) => counts[state] > 0);

  return (
    <section className="framedock-accounts" aria-label={tr("账号管理")}>
      <dl className="account-summary-grid" aria-label={tr("Muse 账号统计")}>
        <div className="account-summary account-summary-total">
          <dt>{tr("账号总数")}</dt>
          <dd>
            <span>{data ? numbers.format(accounts.length) : '—'}</span>
            <span className="account-status-bar" role={breakdown.length ? 'img' : undefined}
              aria-hidden={!breakdown.length}
              aria-label={breakdown.map((state) => `${statusLabels[state]} ${counts[state]}`).join('，')}>
              {breakdown.map((state) => (
                <span key={state} data-status={state} style={{ flexGrow: counts[state] }} />
              ))}
            </span>
          </dd>
        </div>
        {summaryCards.map(({ state, label, icon: Icon }) => (
          <div key={state} className="account-summary">
            <dt>{label}</dt>
            <dd>{data ? numbers.format(counts[state]) : '—'}</dd>
            <Icon className="account-summary-icon" data-status={state} aria-hidden="true" />
          </div>
        ))}
      </dl>
      <div className="account-list-controls flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 flex-1 basis-60">
          <AdminListToolbar searchLabel={tr("搜索邮箱或备注")} query={query}
            onQueryChange={(value) => { setQuery(value); setPage(1); }}
            paginationLabel={tr("账号列表分页")} page={currentPage} size={pageSize} total={filtered.length}
            offset={offset} visible={rows.length} disabled={isLoading} onPageChange={setPage}>
            <AdminListFilter label={tr("筛选账号状态")} allLabel={tr("全部状态")} value={status} options={statusLabels}
              onChange={(value) => { setStatus(value); setPage(1); }} />
          </AdminListToolbar>
        </div>
        <Button size="sm" variant="outline" onClick={() => setAction({ name: 'all' })} disabled={!accounts.some((account) => account.enabled)}>{tr("批量保活")}</Button>
        <Button size="sm" onClick={(event) => setTrigger(event.currentTarget)}>
          <Plus className="size-4" />{tr("新增账号")} </Button>
      </div>
      <AdminList label={tr("Muse 账号列表")} columns={columns} rows={rows} rowKey={(account) => account.id}
        className="min-w-[980px]" loading={isLoading} errorMessage={error?.message}
        onRetry={() => void mutate()} emptyMessage={search || status ? tr("没有符合条件的账号") : tr("暂无 Muse 账号")}
        renderCells={(account) => {
          const name = accountEmail(account) || tr("未获取邮箱");
          const weeklyUsed = account.quota?.weekly_used_pct;
          const extraLeft = account.quota?.extra_left;
          const quotaPending = quotaRefreshes[account.id]?.pending;
          const availability = account.checking ? 'checking' : account.ok === true ? 'healthy' : account.ok === false ? 'error' : 'pending';
          const availabilityLabel = { checking: tr("检测中"), healthy: tr("可用"), error: tr("不可用"), pending: tr("待检测") }[availability];
          return (
            <>
              <TableCell className="truncate pl-4! font-medium" title={name}>{name}</TableCell>
              <TableCell className="text-muted-foreground">
                {weeklyUsed != null && <div>{tr("本周已用")} {weeklyUsed}%</div>}
                {extraLeft && <div className="truncate" title={extraLeft}>{extraLeft}</div>}
                {weeklyUsed == null && !extraLeft && !quotaPending && (account.checking ? tr("查询中…") : tr("未查询"))}
                {account.quota?.checked_at && <div className="text-xs">{tr("上次查询 {0}", [formatTime(account.quota.checked_at)])}</div>}
                {quotaPending && <div role="status" className="text-xs">{tr("正在后台刷新额度…")}</div>}
              </TableCell>
              <TableCell><span className="inline-flex items-center gap-1.5">
                <span className="account-status-dot" data-status={account.enabled ? 'healthy' : 'disabled'} aria-hidden="true" />
                {account.enabled ? tr("已启用") : tr("已停用")}
              </span></TableCell>
              <TableCell><span className="inline-flex items-center gap-1.5">
                <span className="account-status-dot" data-status={availability === 'checking' ? 'pending' : availability} aria-hidden="true" />
                {availabilityLabel}
              </span></TableCell>
              <TableCell className="text-muted-foreground">{formatTime(account.last_used)}</TableCell>
              <TableCell className="text-muted-foreground">{formatTime(account.last_imported_at ?? account.created_at)}</TableCell>
              <TableCell className="truncate text-muted-foreground" title={account.remark || undefined}>{account.remark || '—'}</TableCell>
              <TableCell className="text-center">
                <AccountActionMenu account={{ ...account, label: name }} select={(actionName) => {
                  setAction({ name: actionName, account });
                  if (actionName === 'quota') void refreshQuota(account);
                }} />
              </TableCell>
            </>
          );
        }} />
      {quotaDialogAccount && <AccountQuotaDialog name={accountEmail(quotaDialogAccount) || tr("未获取邮箱")}
        quota={quotaDialogAccount.quota} pending={!!quotaRefreshes[quotaDialogAccount.id]?.pending}
        error={quotaRefreshes[quotaDialogAccount.id]?.error} refresh={() => void refreshQuota(quotaDialogAccount)}
        close={() => setAction(undefined)} />}
      {action && action.name !== 'quota' && <AccountActionDialog action={action.name}
        account={action.account && { ...action.account, label: accountEmail(action.account) || tr("未获取邮箱") }}
        close={() => setAction(undefined)} refresh={() => void mutate()} />}
      {trigger && <ImportAccountDialog trigger={trigger} browserLogin={browserLogin} onBrowserLogin={async (method) => {
        await updateBrowserLogin(() => requestMuseLogin(museLoginEndpoint, method), { revalidate: false });
      }} close={() => {
        setTrigger(null);
        void mutate();
      }} onSaved={() => {
        setTrigger(null);
        setQuery('');
        setStatus('');
        setPage(1);
        void mutate();
      }} />}
    </section>
  );
}
