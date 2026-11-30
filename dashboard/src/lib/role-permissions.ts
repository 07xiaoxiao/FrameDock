import { menuTree } from '../layouts/full/vertical/sidebar/management-menu';

export type RoleCode = 'admin' | 'user';
export type PermissionAction = 'read' | 'modify' | 'delete';
export type RolePermissions = Record<string, Partial<Record<PermissionAction, boolean>>>;
export type Role = { code: RoleCode; name: string; description: string; enabled: boolean; permissions: RolePermissions };

export const roleSettingsEndpoint = '/api/local-admin/roles';
export const roleManagementPath = '/admin/roles';
export const permissionColumns = [
  { key: 'read', label: '可读' }, { key: 'modify', label: '可修改' }, { key: 'delete', label: '可删除' },
] as const;

const modifiable = new Set([
  '/admin/accounts', '/admin/api-test', '/admin/keys', '/admin/users', roleManagementPath,
  '/admin/menus', '/admin/service-settings',
]);
const deletable = new Set(['/admin/accounts', '/admin/media', '/admin/records/tasks']);
export const permissionMenus = menuTree.map((group) => ({
  ...group,
  children: group.children.map((menu) => {
    const actions: PermissionAction[] = ['read'];
    if (modifiable.has(menu.id)) actions.push('modify');
    if (deletable.has(menu.id)) actions.push('delete');
    return { ...menu, actions };
  }),
}));
const actionsByMenu = new Map(permissionMenus.flatMap(({ children }) => children.map(({ id, actions }) => [id, actions])));
export const isRecoveryRoleMenu = (code: RoleCode, path: string) => code === 'admin' && path === roleManagementPath;

export function rolePermissions(code: RoleCode, stored: RolePermissions | null): RolePermissions {
  return Object.fromEntries([...actionsByMenu].map(([path, actions]) => {
    const fallback = stored === null && (code === 'admin' || path === '/admin/accounts');
    const read = isRecoveryRoleMenu(code, path) ||
      (stored?.[path]?.read ?? (fallback || stored === null && code === 'user' && path === '/admin/integration'));
    const row = Object.fromEntries(actions.map((action) => [action,
      read && (action === 'read' || isRecoveryRoleMenu(code, path) || (stored?.[path]?.[action] ?? fallback)),
    ]));
    return [path, row];
  }));
}

export function validRolePermissions(input: unknown): input is RolePermissions {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return false;
  return Object.entries(input).every(([path, values]) => {
    const actions = actionsByMenu.get(path);
    return !!actions && !!values && typeof values === 'object' && !Array.isArray(values) &&
      Object.entries(values).every(([action, enabled]) =>
        actions.some((candidate) => candidate === action) && typeof enabled === 'boolean');
  });
}

export function canAccessRoleMenu(role: Role | undefined, path: string, action: PermissionAction = 'read') {
  return !!role && (isRecoveryRoleMenu(role.code, path) ||
    (role.enabled && role.permissions[path]?.read === true && role.permissions[path]?.[action] === true));
}
