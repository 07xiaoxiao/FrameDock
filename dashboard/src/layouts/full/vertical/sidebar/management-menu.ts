import { BookOpen, ChartNoAxesColumnIncreasing, ClipboardList, ContactRound, Cookie, FileText, History, Images, KeyRound, ListChecks, ListTree, Settings, ShieldCheck, SlidersHorizontal, Terminal, Users } from 'lucide-react';
import type { ChildItem, MenuItem } from './sidebaritems';

export const managementMenu: MenuItem[] = [{
  heading: 'Muse',
  items: [
    { name: '账号管理', url: '/admin/accounts', icon: ContactRound },
    { name: '接入指南', url: '/admin/integration', icon: BookOpen },
    { name: '接口测试', url: '/admin/api-test', icon: Terminal },
    { name: 'Key 管理', url: '/admin/keys', icon: KeyRound },
    { name: '使用统计', url: '/admin/usage-stats', icon: ChartNoAxesColumnIncreasing },
    { name: '媒体库', url: '/admin/media', icon: Images },
    { name: 'Cookie 工具', url: '/admin/cookie-tools', icon: Cookie },
  ],
}, {
  items: [
    {
      name: '系统管理',
      id: 'system',
      icon: Settings,
      items: [
        { name: '用户管理', url: '/admin/users', icon: Users },
        { name: '角色管理', url: '/admin/roles', icon: ShieldCheck },
        { name: '菜单管理', url: '/admin/menus', icon: ListTree },
        { name: '服务设置', url: '/admin/service-settings', icon: SlidersHorizontal },
      ],
    },
    {
      name: '记录管理',
      id: 'records',
      icon: ClipboardList,
      items: [
        { name: '请求记录', url: '/admin/records/requests', icon: FileText },
        { name: '操作记录', url: '/admin/records/operations', icon: History },
        { name: '任务记录', url: '/admin/records/tasks', icon: ListChecks },
      ],
    },
  ],
}];

export type MenuSetting = { name?: string; hidden?: boolean; order?: number };
export type MenuSettings = Record<string, MenuSetting>;
export type MenuSettingsSnapshot = { version: number; settings: MenuSettings };
export type MenuNode = {
  id: string;
  name: string;
  parentId: string | null;
  order: number;
  locked: boolean;
  children: MenuNode[];
};

const itemKey = (item: ChildItem) => item.url ?? String(item.id);
const lockedIds = new Set(['system', '/admin/menus']);
export const museMenuId = 'muse';

function toMenuNode(item: ChildItem, index: number, parentId: string | null): MenuNode {
  const id = itemKey(item);
  return {
    id, name: item.name, parentId, order: (index + 1) * 10, locked: lockedIds.has(id),
    children: (item.items ?? []).map((child, position) => toMenuNode(child, position, id)),
  };
}

export const menuTree = managementMenu.flatMap((section) => section.heading
  ? [toMenuNode({ id: museMenuId, name: section.heading, items: section.items }, 0, null)]
  : (section.items ?? []).map((item, index) => toMenuNode(item, index, null)));

export const editableMenus = menuTree.flatMap((group) => [group, ...group.children]);

export function sortMenuNodes(nodes: MenuNode[], settings: MenuSettings): MenuNode[] {
  return [...nodes].sort((a, b) => (settings[a.id]?.order ?? a.order) - (settings[b.id]?.order ?? b.order));
}

export function resolveManagementMenu(
  settings: MenuSettings, canRead: (path: string) => boolean = () => true,
  localize: (name: string) => string = (name) => name,
): MenuItem[] {
  function arrange(items: ChildItem[]): ChildItem[] {
    return items.map((item, index) => {
      const id = itemKey(item);
      const entry = settings[id];
      const locked = lockedIds.has(id);
      return {
        hidden: !locked && entry?.hidden,
        order: entry?.order ?? (index + 1) * 10,
        item: { ...item, name: (!locked && entry?.name) || localize(item.name), items: item.items && arrange(item.items) },
      };
    }).filter(({ hidden, item }) => !hidden && (!item.url || canRead(item.url)) && (!item.items || item.items.length > 0))
      .sort((left, right) => left.order - right.order)
      .map(({ item }) => item);
  }
  return managementMenu.filter((section) => !section.heading || !settings[museMenuId]?.hidden)
    .map((section) => ({
      ...section,
      heading: section.heading && (settings[museMenuId]?.name || localize(section.heading)),
      items: arrange(section.items ?? []),
    }))
    .filter((section) => section.items.length > 0);
}
