import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useIsAdmin } from "@/lib/useIsAdmin";
import { useSignupEnabled, useSetSignupEnabled } from "@/lib/appSettings";
import { toast } from "sonner";
import { ShieldOff } from "lucide-react";

export const Route = createFileRoute("/_authenticated/admin/")({
  component: AdminPage,
});

function AdminPage() {
  const isAdmin = useIsAdmin();

  const { data: companies = [], isLoading } = useQuery({
    queryKey: ["admin-companies"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("companies")
        .select("id, company_name, email, user_id, currency_code, created_at")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  const { data: profiles = [] } = useQuery({
    queryKey: ["admin-profiles"],
    enabled: isAdmin,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("id, email, full_name");
      if (error) throw error;
      return data ?? [];
    },
  });

  if (!isAdmin) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16 text-center text-muted-foreground">
        <ShieldOff className="h-10 w-10" />
        <div className="text-lg font-medium">Admin access required</div>
        <p className="text-sm">You don't have permission to view this page.</p>
      </div>
    );
  }

  const emailByUser = new Map(profiles.map((p) => [p.id, p.email]));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Admin</h1>
        <p className="text-sm text-muted-foreground">Global view across all users and companies.</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Users</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{profiles.length}</CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Companies</CardTitle></CardHeader><CardContent className="text-3xl font-bold">{companies.length}</CardContent></Card>
      </div>

      <SignupToggleCard />

      <Card>
        <CardHeader><CardTitle>All companies</CardTitle></CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead>Owner</TableHead>
                  <TableHead>Currency</TableHead>
                  <TableHead>Created</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && <TableRow><TableCell colSpan={4}>Loading…</TableCell></TableRow>}
                {!isLoading && companies.length === 0 && (
                  <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground py-8">No companies yet.</TableCell></TableRow>
                )}
                {companies.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Link to="/companies/$id" params={{ id: c.id }} className="hover:underline">{c.company_name}</Link>
                    </TableCell>
                    <TableCell>{emailByUser.get(c.user_id) ?? c.user_id.slice(0, 8)}</TableCell>
                    <TableCell>{c.currency_code}</TableCell>
                    <TableCell>{new Date(c.created_at).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function SignupToggleCard() {
  const { enabled, loading } = useSignupEnabled();
  const setEnabled = useSetSignupEnabled();
  return (
    <Card>
      <CardHeader>
        <CardTitle>Public sign up</CardTitle>
        <CardDescription>Control whether new users can create accounts from the /auth page.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between rounded-md border p-4">
          <div className="space-y-0.5">
            <Label className="text-base">Allow sign up</Label>
            <p className="text-sm text-muted-foreground">
              {enabled ? "Anyone can create an account." : "Only existing users can sign in."}
            </p>
          </div>
          <Switch
            checked={enabled}
            disabled={loading || setEnabled.isPending}
            onCheckedChange={(v) =>
              setEnabled.mutate(v, {
                onSuccess: () => toast.success(v ? "Sign up enabled" : "Sign up disabled"),
                onError: (e: Error) => toast.error(e.message),
              })
            }
          />
        </div>
      </CardContent>
    </Card>
  );
}
