'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BellRing, LayoutDashboard, FileText, Users, Settings, type LucideIcon } from 'lucide-react';

import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@/components/ui/sidebar';
import { Badge } from '@/components/ui/badge';
import { useUpgradePrompt } from '@/components/subscription/upgrade-prompt';
import { usePlanState } from '@/hooks/subscription';
import { REMINDERS_LINK } from '@/lib/pro-gate';

interface NavItem {
  title: string;
  url: string;
  icon: LucideIcon;
}

const REMINDERS_TITLE = 'Recordatorios automáticos';

const navItems: NavItem[] = [
  {
    title: 'Dashboard',
    url: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    title: 'Facturas',
    url: '/invoices',
    icon: FileText,
  },
  {
    title: 'Clientes',
    url: '/clients',
    icon: Users,
  },
  {
    title: REMINDERS_TITLE,
    url: REMINDERS_LINK,
    icon: BellRing,
  },
  {
    title: 'Configuración',
    url: '/settings',
    icon: Settings,
  },
];

export function NavMain() {
  const pathname = usePathname();
  const { gate } = usePlanState();
  const { openUpgradePrompt } = useUpgradePrompt();

  return (
    <SidebarGroup>
      <SidebarGroupLabel>Navegación</SidebarGroupLabel>
      <SidebarMenu>
        {navItems.map(item => {
          if (item.title === REMINDERS_TITLE) {
            return (
              <SidebarMenuItem key={item.title}>
                {gate.sidebarOpens === 'upgrade_prompt' ? (
                  <SidebarMenuButton
                    tooltip={item.title}
                    onClick={openUpgradePrompt}
                    data-testid="nav_reminders"
                  >
                    <item.icon />
                    <span>{item.title}</span>
                    {gate.showBadge && (
                      <Badge
                        variant="secondary"
                        className="ml-auto group-data-[collapsible=icon]:hidden"
                        data-testid="nav_reminders_pro_badge"
                      >
                        PRO
                      </Badge>
                    )}
                  </SidebarMenuButton>
                ) : (
                  <SidebarMenuButton asChild tooltip={item.title}>
                    <Link href={item.url} data-testid="nav_reminders">
                      <item.icon />
                      <span>{item.title}</span>
                    </Link>
                  </SidebarMenuButton>
                )}
              </SidebarMenuItem>
            );
          }

          const isActive = pathname === item.url || pathname.startsWith(`${item.url}/`);

          return (
            <SidebarMenuItem key={item.title}>
              <SidebarMenuButton asChild isActive={isActive} tooltip={item.title}>
                <Link href={item.url}>
                  <item.icon />
                  <span>{item.title}</span>
                </Link>
              </SidebarMenuButton>
            </SidebarMenuItem>
          );
        })}
      </SidebarMenu>
    </SidebarGroup>
  );
}
