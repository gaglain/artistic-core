import { Link, useRouterState } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users,
  FolderKanban,
  ListChecks,
  CalendarRange,
  Receipt,
  Archive,
  Mic,
  Settings,
  LogOut,
  ExternalLink,
  Inbox,
  Palette,
  Bell,
} from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";
import { supabase } from "@/integrations/supabase/client";
import { useNavigate } from "@tanstack/react-router";
import { useSiteContent, pick } from "@/lib/use-site-content";
import { imageUrl } from "@/lib/site-blocks";

const workspace = [
  { title: "Dashboard", url: "/dashboard", icon: LayoutDashboard },
  { title: "Inbox", url: "/inbox", icon: Inbox },
  { title: "Notifications", url: "/notifications", icon: Bell },
  { title: "CRM", url: "/crm", icon: Users },
  { title: "Projets", url: "/projects", icon: FolderKanban },
  { title: "Tâches", url: "/tasks", icon: ListChecks },
  { title: "Contenu & social", url: "/content", icon: CalendarRange },
  { title: "Finance", url: "/finance", icon: Receipt },
  { title: "Ressources", url: "/resources", icon: Archive },
  { title: "Réunions", url: "/meetings", icon: Mic },
  { title: "Site vitrine", url: "/site", icon: Palette },
];

export function AppSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const currentPath = useRouterState({ select: (r) => r.location.pathname });
  const navigate = useNavigate();
  const isActive = (path: string) => currentPath.startsWith(path);
  const { data: content } = useSiteContent();
  const brandName = pick(content, "global.brand", "name", "Studio OS");
  const initial = pick(content, "global.brand", "initial", "S");
  const logoRaw = pick(content, "global.brand", "logo_url", "");
  const logoUrl = logoRaw
    ? logoRaw.startsWith("http") || logoRaw.startsWith("/")
      ? logoRaw
      : imageUrl(logoRaw)
    : "";

  async function handleSignOut() {
    await supabase.auth.signOut();
    navigate({ to: "/auth" });
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <Link to="/dashboard" className="flex items-center gap-2 px-2 py-2">
          {logoUrl ? (
            <img src={logoUrl} alt={brandName} className="w-7 h-7 rounded-full object-cover" />
          ) : (
            <span className="w-7 h-7 rounded-full bg-accent flex items-center justify-center text-accent-foreground font-serif">
              {initial}
            </span>
          )}
          {!collapsed && <span className="font-serif text-lg truncate">{brandName}</span>}
        </Link>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Espace de travail</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {workspace.map((item) => (
                <SidebarMenuItem key={item.url}>
                  <SidebarMenuButton asChild isActive={isActive(item.url)}>
                    <Link to={item.url} className="flex items-center gap-2">
                      <item.icon className="h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarGroup>
          <SidebarGroupLabel>Réglages</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={isActive("/settings")}>
                  <Link to="/settings" className="flex items-center gap-2">
                    <Settings className="h-4 w-4" />
                    {!collapsed && <span>Réglages</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
              <SidebarMenuItem>
                <SidebarMenuButton asChild>
                  <Link to="/" className="flex items-center gap-2">
                    <ExternalLink className="h-4 w-4" />
                    {!collapsed && <span>Voir le site</span>}
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton onClick={handleSignOut}>
              <LogOut className="h-4 w-4" />
              {!collapsed && <span>Déconnexion</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
