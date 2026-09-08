import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { toast } from "sonner";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { useSignupEnabled } from "@/lib/appSettings";

function PasswordInput({
  value,
  onChange,
  autoComplete,
}: {
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        type={show ? "text" : "password"}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        autoComplete={autoComplete}
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
        aria-label={show ? "Hide password" : "Show password"}
        tabIndex={-1}
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

type Search = { mode?: "signin" | "signup" | "forgot" };
export const Route = createFileRoute("/auth")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): Search => ({
    mode: (s.mode as Search["mode"]) ?? "signin",
  }),
  component: AuthPage,
});

function AuthPage() {
  const { mode } = Route.useSearch();
  
  const { enabled: signupEnabled } = useSignupEnabled();
  const initialTab = mode === "signup" && !signupEnabled ? "signin" : (mode ?? "signin");
  const [tab, setTab] = useState<string>(initialTab);

  const effectiveTab = tab === "signup" && !signupEnabled ? "signin" : tab;

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 p-4">
      <Card className="w-full max-w-md">
        <CardHeader>
          <CardTitle>Welcome to MultiInvoice</CardTitle>
          <CardDescription>
            {signupEnabled ? "Sign in or create an account to continue." : "Sign in to continue."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={effectiveTab} onValueChange={setTab}>
            <TabsList className={`grid w-full ${signupEnabled ? "grid-cols-3" : "grid-cols-2"}`}>
              <TabsTrigger value="signin">Sign in</TabsTrigger>
              {signupEnabled && <TabsTrigger value="signup">Sign up</TabsTrigger>}
              <TabsTrigger value="forgot">Forgot</TabsTrigger>
            </TabsList>
            <TabsContent value="signin"><SignIn /></TabsContent>
            {signupEnabled && <TabsContent value="signup"><SignUp /></TabsContent>}
            <TabsContent value="forgot"><Forgot /></TabsContent>
          </Tabs>
          <div className="mt-4 text-center text-xs text-muted-foreground">
            <Link to="/" className="hover:underline">Back to home</Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

const emailSchema = z.string().trim().email("Invalid email").max(255);
const passwordSchema = z.string().min(6, "Min 6 characters").max(72);

function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ep = emailSchema.safeParse(email);
    const pp = passwordSchema.safeParse(password);
    if (!ep.success) return toast.error(ep.error.issues[0].message);
    if (!pp.success) return toast.error(pp.error.issues[0].message);
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email: ep.data, password: pp.data });
    if (error) {
      setLoading(false);
      return toast.error(error.message);
    }
    toast.success("Welcome back!");
    // Determine redirect target from ?redirect=... if same-origin, else /dashboard.
    const params = new URLSearchParams(window.location.search);
    const raw = params.get("redirect");
    let target = "/dashboard";
    if (raw) {
      try {
        const url = new URL(raw, window.location.origin);
        if (url.origin === window.location.origin && url.pathname !== "/auth") {
          target = url.pathname + url.search + url.hash;
        }
      } catch { /* ignore */ }
    }
    // Wait briefly for the session cookie to be committed, then hard-navigate
    // so the protected route's beforeLoad sees the fresh session cleanly.
    if (data.session) {
      window.location.assign(target);
    } else {
      setLoading(false);
    }
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="space-y-1"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
      <div className="space-y-1"><Label>Password</Label><PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></div>
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Signing in…" : "Sign in"}</Button>
    </form>
  );
}

function SignUp() {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ep = emailSchema.safeParse(email);
    const pp = passwordSchema.safeParse(password);
    if (!ep.success) return toast.error(ep.error.issues[0].message);
    if (!pp.success) return toast.error(pp.error.issues[0].message);
    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: ep.data,
      password: pp.data,
      options: {
        emailRedirectTo: window.location.origin + "/dashboard",
        data: { full_name: fullName.trim() || undefined },
      },
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Account created. Check your email to confirm.");
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="space-y-1"><Label>Full name</Label><Input value={fullName} onChange={(e) => setFullName(e.target.value)} /></div>
      <div className="space-y-1"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" /></div>
      <div className="space-y-1"><Label>Password</Label><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></div>
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Creating…" : "Create account"}</Button>
    </form>
  );
}

function Forgot() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const ep = emailSchema.safeParse(email);
    if (!ep.success) return toast.error(ep.error.issues[0].message);
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(ep.data, {
      redirectTo: window.location.origin + "/reset-password",
    });
    setLoading(false);
    if (error) return toast.error(error.message);
    toast.success("Reset link sent — check your email.");
  };
  return (
    <form className="space-y-3" onSubmit={submit}>
      <div className="space-y-1"><Label>Email</Label><Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
      <Button type="submit" className="w-full" disabled={loading}>{loading ? "Sending…" : "Send reset link"}</Button>
    </form>
  );
}
