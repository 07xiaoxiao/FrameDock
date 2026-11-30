import type { PermissionAction } from './src/lib/role-permissions';

export function pagePermissionFor(localPath: string, method = ''): [string, PermissionAction] | undefined {
  const path = localPath.slice('/api/local-admin'.length);
  const requested = method === 'GET' ? 'read' : method === 'DELETE' ? 'delete' : 'modify';
  if (path === '/menu-settings') return method === 'GET' ? undefined : ['/admin/menus', 'modify'];
  if (path === '/usage-stats') return ['/admin/usage-stats', 'read'];
  if (path === '/muse-api-test') return ['/admin/api-test', 'read'];
  if (path === '/muse-login') return ['/admin/accounts', method === 'GET' ? 'read' : 'modify'];
  if (path === '/muse-accounts') return ['/admin/accounts', requested];
  if (/^\/client-keys(?:\/|$)/.test(path)) return ['/admin/keys', requested];
  if (/^\/(users|employees)(?:\/|$)/.test(path)) return ['/admin/users', requested];

  const admin = path.match(/^\/muse-admin\/(accounts|tasks|media|generation-queue|apikey|extension|update|activity)(?:\/|$)/)?.[1];
  if (admin === 'accounts') return ['/admin/accounts', requested];
  if (admin === 'tasks') return ['/admin/records/tasks', method === 'GET' ? 'read' : 'delete'];
  if (admin === 'media') return ['/admin/media', method === 'GET' ? 'read' : 'delete'];
  if (admin === 'apikey') return ['/admin/service-settings', 'modify'];
  if (admin === 'generation-queue' || admin === 'update') return ['/admin/service-settings', requested];
  if (admin === 'extension') return ['/admin/cookie-tools', 'read'];
  if (admin === 'activity') {
    return [path.endsWith('/operations') ? '/admin/records/operations' : '/admin/records/requests', 'read'];
  }
}
