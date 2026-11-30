import { tr } from '@/context/language/locale';
import { useState, type FormEvent } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { MuseActionDialog } from '@/components/admin/muse-action-dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { museAdmin, museRequest } from '@/lib/muse-admin';

type Release = {
  product: string;
  local_version: string;
  released_at: string | null;
  deployment: 'systemd' | 'local';
  highlights: string[];
};
const queueUrl = museAdmin + '/generation-queue';
const keyUrl = museAdmin + '/apikey';
const releaseUrl = museAdmin + '/update/check';
const getQueue = (url: string) => museRequest<{ queue_timeout: number }>(url);
const getMasterKey = () => museRequest<{ api_key: string }>(keyUrl);
const getRelease = (url: string) => museRequest<Release>(url);
const sectionStyle = 'grid gap-3 border border-border bg-background p-4';

export default function ServiceSettingsPage() {
  const { data: queue, error: queueError, mutate: updateQueue } = useSWR(queueUrl, getQueue);
  const { data: release, error: releaseError, isLoading: loadingRelease, mutate: reloadRelease } = useSWR(releaseUrl, getRelease);
  const [savingQueue, setSavingQueue] = useState(false);
  const [key, setKey] = useState('');
  const [loadingKey, setLoadingKey] = useState(false);
  const [rotateDialogOpen, setRotateDialogOpen] = useState(false);

  async function saveQueue(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingQueue) return;
    const queue_timeout = Number(new FormData(event.currentTarget).get('queue_timeout'));
    setSavingQueue(true);
    try {
      const result = await museRequest<{ queue_timeout: number }>(queueUrl, 'PUT', { queue_timeout });
      await updateQueue(result, { revalidate: false });
      toast.success(tr("排队时限已保存"));
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSavingQueue(false);
    }
  }

  async function revealKey() {
    if (key) { setKey(''); return; }
    setLoadingKey(true);
    try { setKey((await getMasterKey()).api_key); }
    catch (error) { toast.error((error as Error).message); }
    finally { setLoadingKey(false); }
  }

  return (
    <section aria-label={tr("服务设置")} className="grid gap-4">
      <section className={sectionStyle} aria-labelledby="queue-setting">
        <h2 className="font-semibold" id="queue-setting">{tr("排队时限")}</h2>
        <p className="text-sm text-muted-foreground">{tr("排队时间独立计算。任务拿到账号和并发槽位后才开始计算生成时间。")}</p>
        {queueError && <p role="alert" className="text-sm">{queueError.message} <Button variant="outline" size="sm" onClick={() => void updateQueue()}>{tr("重试")}</Button></p>}
        {queue && <form onSubmit={(event) => void saveQueue(event)} className="flex flex-wrap items-end gap-3">
          <div className="grid gap-2">
            <Label htmlFor="queue-timeout">{tr("排队时限（秒，0 为不限）")}</Label>
            <Input id="queue-timeout" name="queue_timeout" className="w-48 rounded-none" type="number" min={0} max={86400} step={1}
              key={queue.queue_timeout} defaultValue={queue.queue_timeout} required disabled={savingQueue} />
          </div>
          <Button type="submit" className="rounded-none" disabled={savingQueue}>{savingQueue ? tr("保存中…") : tr("保存设置")}</Button>
        </form>}
        {!queue && !queueError && <p role="status" className="text-sm text-muted-foreground">{tr("加载中…")}</p>}
      </section>
      <section className={sectionStyle} aria-labelledby="master-key-setting">
        <h2 className="font-semibold" id="master-key-setting">{tr("服务主 Key")}</h2>
        <p className="text-sm text-muted-foreground">{tr("主 Key 可访问服务管理接口。轮换后，使用旧主 Key 的程序需要更新配置。")}</p>
        {key && <code className="select-all break-all border border-border bg-muted p-2 text-sm" aria-label={tr("主 Key")}>{key}</code>}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" className="rounded-none" disabled={loadingKey} onClick={() => void revealKey()}>{key ? tr("隐藏主 Key") : tr("显示主 Key")}</Button>
          {key && <Button variant="outline" className="rounded-none" onClick={() => {
            void navigator.clipboard.writeText(key).then(() => toast.success(tr("已复制主 Key")), () => toast.error(tr("复制失败，请手动复制")));
          }}>{tr("复制")}</Button>}
          <Button variant="outline" className="rounded-none" onClick={() => setRotateDialogOpen(true)}>{tr("轮换主 Key")}</Button>
        </div>
      </section>
      <section className={sectionStyle} aria-labelledby="update-setting">
        <h2 className="font-semibold" id="update-setting">{tr("FrameDock 版本")}</h2>
        {loadingRelease && <p role="status" className="text-sm text-muted-foreground">{tr("正在读取发布信息…")}</p>}
        {releaseError && <p role="alert" className="text-sm">{tr("无法读取发布信息。")} <Button variant="outline" size="sm" onClick={() => void reloadRelease()}>{tr("重试")}</Button></p>}
        {release && <div className="grid gap-2 text-sm">
          <p className="font-medium">{release.product} {release.local_version}</p>
          <p className="text-muted-foreground">
            {release.released_at && <><time dateTime={release.released_at}>{release.released_at}</time> · </>}
            {release.deployment === 'systemd' ? tr("systemd 部署") : tr("本地部署")}
          </p>
          <p className="text-muted-foreground">{tr("更新通过 FrameDock 发布流程部署。")}</p>
          {release.highlights.length > 0 && <ul className="list-disc space-y-1 pl-5">{release.highlights.map((item) => <li key={item}>{tr(item)}</li>)}</ul>}
        </div>}
      </section>
      {rotateDialogOpen && <MuseActionDialog title={tr("轮换主 Key")}
        description={tr("新主 Key 将立即生效。使用旧主 Key 的应用和扩展需要更新配置，已生成的客户端 Key 仍可使用。")}
        destructive button={tr("确认轮换")} close={() => setRotateDialogOpen(false)} action={async () => {
          const result = await museRequest<{ api_key: string }>(keyUrl + '/rotate', 'POST');
          setKey(result.api_key);
          toast.success(tr("已轮换主 Key"));
        }} />}
    </section>
  );
}
