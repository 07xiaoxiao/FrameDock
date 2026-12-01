import { tr } from '@/context/language/locale';
import { useMemo, type FC, type ReactElement } from 'react';
import Sidebar from './vertical/sidebar/Sidebar';
import Header from './vertical/header/Header';
import ProfileMenu from './vertical/header/Profile';
import { DashboardSearch } from './vertical/header/Search';
import { editableMenus, resolveManagementMenu } from './vertical/sidebar/management-menu';
import { useMenuSettings } from '@/lib/use-menu-settings';
import { SidebarInset, SidebarProvider } from 'src/components/ui/sidebar';
import { cn } from 'src/lib/utils';
import { Link, Outlet, useLoaderData, useLocation, useMatches } from 'react-router';

const menuPaths = new Set(editableMenus.filter(({ id }) => id.startsWith('/')).map(({ id }) => id));
function normalizeMenuPath(path: string) {
  try { return decodeURI(path).toLowerCase().replace(/\/+$/, ''); }
  catch { return path; }
}
const FullLayout: FC<{ sidebar?: ReactElement; header?: ReactElement }> = ({ sidebar, header }) => {
  const { nickname, readable } = useLoaderData<{ nickname: string; readable: string[] }>();
  const path = normalizeMenuPath(useLocation().pathname);
  const { data } = useMenuSettings();
  const menu = useMemo(() => resolveManagementMenu(data?.settings ?? {}, (route) => readable.includes(route), tr), [data, readable]);
  const allowed = !menuPaths.has(path) || readable.includes(path);
  const fullWidthList = useMatches().some(({ handle }) =>
    (handle as { fullWidthList?: boolean } | undefined)?.fullWidthList === true
  );
  const workspace = useMatches().some(({ handle }) =>
    (handle as { workspace?: boolean } | undefined)?.workspace === true
  );

  return (
    <SidebarProvider
           defaultOpen={true}
      style={{ "--sidebar-width-icon": "52px" } as React.CSSProperties}
    >

        {sidebar ?? <Sidebar menu={menu} />}

      <SidebarInset className={cn("min-w-0 overflow-clip rounded-none! xl:m-2 xl:overflow-hidden xl:outline xl:outline-border",
        !header && "framedock-dashboard-shell")}>
        {/* Top Header  */}
       {header ?? <Header search={<DashboardSearch menu={menu} />} profile={<ProfileMenu nickname={nickname} />} />}

          {/* Body Content  */}
          <div className={cn("flex flex-1 flex-col gap-4", workspace ? "min-h-0 p-2" : "p-4")}>
          <div className={cn("w-full mx-auto", !fullWidthList && "container")}>
            <div className={workspace ? "min-h-0" : "min-h-[calc(100vh-140px)]"}>
              {allowed ? <Outlet /> : <section aria-label={tr("访问受限")} className="grid justify-items-start gap-2 border border-border p-4 text-sm">
                <p>{tr("当前角色没有查看此页面的权限。")}</p>
                <Link to="/" className="underline underline-offset-2">{tr("返回可用页面")}</Link>
              </section>}
            </div>
          </div>
        </div>


      </SidebarInset>
    </SidebarProvider>
  );
};

export default FullLayout;
