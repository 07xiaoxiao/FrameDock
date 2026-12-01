import React from 'react';
import NavCollapse from './nav-collapse';
import FullLogo from '../../shared/logo/FullLogo';

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
} from 'src/components/ui/sidebar';
import { Badge } from 'src/components/ui/badge';
import type { MenuItem } from './sidebaritems';
import { managementMenu } from './management-menu';

const SidebarLayout = ({ menu = managementMenu, ...props }: React.ComponentProps<typeof Sidebar> & { menu?: MenuItem[] }) => {
  return <DashboardSidebar menu={menu} {...props} />;
};

export function DashboardSidebar({ menu, footer, menuExtra, ...props }: React.ComponentProps<typeof Sidebar> & {
  menu: MenuItem[]; footer?: React.ReactNode; menuExtra?: React.ReactNode;
}) {
  return (
     <Sidebar
            variant="inset"
            collapsible="icon"
            {...props}
            className="sidebar-box **:data-[slot=sidebar-inner]:bg-background **:data-[slot=sidebar-inner]:border **:data-[slot=sidebar-inner]:border-border group-data-[state=collapsed]:hover:shadow-xl"
            side="left"
        >
            <SidebarHeader className="p-3 group-data-[state=collapsed]:px-2.5 flex flex-row items-center justify-between border-b border-border">
                <FullLogo alwaysShowName />
                <Badge className="group-data-[state=collapsed]:hidden" variant={"secondary"}>1.0.0</Badge>
            </SidebarHeader>

            <SidebarContent className="overflow-x-hidden overflow-y-auto overscroll-y-contain">
                    <SidebarGroup className="flex items-center justify-center group-data-[state=collapsed]:px-2 px-3 py-4">
                        <div className="px-0 group-data-[state=collapsed]:px-0 w-full flex flex-col gap-4">
                            <NavCollapse menu={menu} className="text-sm" />
                            {menuExtra}
                        </div>
                    </SidebarGroup>
            </SidebarContent>

            {footer && <SidebarFooter className="p-4 group-data-[state=collapsed]:p-2">
                {footer}
            </SidebarFooter>}

        </Sidebar >

  );
};

export default SidebarLayout;
