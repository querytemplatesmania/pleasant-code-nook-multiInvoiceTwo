import { createFileRoute, Outlet, redirect, Link, useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { Button } from "@/components/ui/button";
import { FileText, FilePlus, UserPlus, LogOut } from "lucide-react";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async ({ location }) => {
    const { data } = await supabase.auth.getSession();
    if (!data.session) {
      throw redirect({ to: "/auth", search: { mode: "signin", redirect: location.href } as never });
    }
  },
  component: Layout,
});

function Layout() {
  const navigate = useNavigate();
  const handleLogout = async () => {
    await supabase.auth.signOut();
    navigate({ to: "/auth", search: { mode: "signin" } as never });
  };
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full bg-muted/20">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0">
          <header className="h-14 flex items-center gap-1 border-b bg-background px-2 sm:px-4">
            <SidebarTrigger />
            <div className="flex-1" />
            <nav className="flex items-center gap-1 md:hidden">
              <Button asChild variant="ghost" size="icon" aria-label="New quote">
                <Link to="/quotes/new"><FileText className="h-5 w-5" /></Link>
              </Button>
              <Button asChild variant="ghost" size="icon" aria-label="New invoice">
                <Link to="/invoices/new"><FilePlus className="h-5 w-5" /></Link>
              </Button>
              <Button asChild variant="ghost" size="icon" aria-label="Clients">
                <Link to="/clients"><UserPlus className="h-5 w-5" /></Link>
              </Button>

              <Button variant="ghost" size="icon" aria-label="Logout" onClick={handleLogout}>
                <LogOut className="h-5 w-5" />
              </Button>
            </nav>
          </header>
          <main className="flex-1 p-4 md:p-6 overflow-x-hidden">
            <Outlet />
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}

