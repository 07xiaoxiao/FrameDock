import { tr } from '@/context/language/locale';
import { lazy } from 'react';
import { Navigate, createBrowserRouter, redirect, useRouteLoaderData } from 'react-router';
import Loadable from '../layouts/full/shared/loadable/Loadable';
import { roleManagementPath } from '@/lib/role-permissions';
import { Button } from '@/components/ui/button';

const FullLayout = Loadable(lazy(() => import('../layouts/full/FullLayout')));
const AccountsPage = Loadable(lazy(() => import('../views/pages/accounts')));
const ApiTestPage = Loadable(lazy(() => import('../views/pages/api-test')));
const IntegrationPage = Loadable(lazy(() => import('../views/pages/integration')));
const KeysPage = Loadable(lazy(() => import('../views/pages/keys')));
const UsageStatsPage = Loadable(lazy(() => import('../views/pages/usage-stats')));
const CookieToolsPage = Loadable(lazy(() => import('../views/pages/cookie-tools')));
const MediaPage = Loadable(lazy(() => import('../views/pages/media')));
const TasksPage = Loadable(lazy(() => import('../views/pages/tasks')));
const ServiceSettingsPage = Loadable(lazy(() => import('../views/pages/service-settings')));
const PeoplePage = Loadable(lazy(() => import('../views/pages/people')));
const RecordsPage = Loadable(lazy(() => import('../views/pages/records')));
const RolesPage = Loadable(lazy(() => import('../views/pages/roles')));
const MenusPage = Loadable(lazy(() => import('../views/pages/menus')));
const Login = Loadable(lazy(() => import('../views/auth/auth2/login')));

function FirstPermittedPage() {
  const { readable } = useRouteLoaderData('admin-shell') as { readable: string[] };
  const first = readable.includes('/admin/users') ? '/admin/users' : readable[0];
  return first ? <Navigate to={first} replace /> : <p className="text-sm text-muted-foreground">{tr("你的账号暂无可用菜单，请联系管理员。")}</p>;
}

function RouteError() {
  return (
    <main className="grid min-h-svh place-items-center bg-background p-4 text-foreground">
      <section className="grid w-full max-w-sm justify-items-start gap-3 border border-border p-5" role="alert">
        <h1 className="text-base font-semibold">{tr("页面加载失败")}</h1>
        <p className="text-sm text-muted-foreground">{tr("请刷新后重试。")}</p>
        <Button size="sm" className="rounded-none" onClick={() => window.location.reload()}>{tr("刷新")}</Button>
      </section>
    </main>
  );
}

const router = createBrowserRouter([
  { path: '/admin/login/', element: <Login key="login" />, errorElement: <RouteError /> },
  { path: '/admin/register/', element: <Login key="register" registration />, errorElement: <RouteError /> },
  { path: '/auth/auth2/login', element: <Navigate to="/admin/login/" replace /> },
  {
    path: '/',
    id: 'admin-shell',
    element: <FullLayout />,
    errorElement: <RouteError />,
    shouldRevalidate: ({ currentUrl, nextUrl, defaultShouldRevalidate }) =>
      currentUrl.pathname !== nextUrl.pathname || defaultShouldRevalidate,
    loader: async ({ request }) => {
      const session = await fetch('/api/local-admin/session', { signal: request.signal });
      if (session.status === 204) {
        const nickname = session.headers.get('X-FrameDock-Nickname');
        const readable = session.headers.get('X-FrameDock-Readable-Menus')?.split(',').filter(Boolean) ?? [roleManagementPath];
        return { nickname: nickname ? decodeURIComponent(nickname) : tr("管理员"), readable };
      }
      if (session.status === 401) return redirect('/admin/login/');
      throw new Response(tr("暂时无法验证登录状态，请刷新重试。"), { status: 503 });
    },
    children: [
      { index: true, element: <FirstPermittedPage /> },
      { path: '/admin/accounts', element: <AccountsPage />, handle: { fullWidthList: true } },
      { path: '/admin/integration', element: <IntegrationPage />, handle: { fullWidthList: true } },
      { path: '/admin/api-test', element: <ApiTestPage />, handle: { fullWidthList: true } },
      { path: '/admin/keys', element: <KeysPage />, handle: { fullWidthList: true } },
      { path: '/admin/usage-stats', element: <UsageStatsPage />, handle: { fullWidthList: true } },
      { path: '/admin/cookie-tools', element: <CookieToolsPage />, handle: { fullWidthList: true } },
      { path: '/admin/media', element: <MediaPage />, handle: { fullWidthList: true } },
      { path: '/admin/service-settings', element: <ServiceSettingsPage />, handle: { fullWidthList: true } },
      { path: '/admin/users', element: <PeoplePage key="users" kind="users" />, handle: { fullWidthList: true } },
      { path: '/admin/roles', element: <RolesPage />, handle: { fullWidthList: true } },
      { path: '/admin/menus', element: <MenusPage />, handle: { fullWidthList: true } },
      { path: '/admin/records/requests', element: <RecordsPage key="requests" kind="requests" />, handle: { fullWidthList: true } },
      { path: '/admin/records/operations', element: <RecordsPage key="operations" kind="operations" />, handle: { fullWidthList: true } },
      { path: '/admin/records/tasks', element: <TasksPage />, handle: { fullWidthList: true } },
      { path: '*', element: <FirstPermittedPage /> },
    ],
  },
]);

export default router;
