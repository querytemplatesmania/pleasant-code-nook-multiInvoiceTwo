import { createFileRoute, Link } from "@tanstack/react-router";
import { InvoiceForm } from "@/features/invoices/InvoiceForm";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/invoices/new")({
  component: () => (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Button asChild variant="ghost" size="icon"><Link to="/invoices"><ArrowLeft className="h-4 w-4" /></Link></Button>
        <h1 className="text-2xl font-bold">New invoice</h1>
      </div>
      <InvoiceForm />
    </div>
  ),
});
