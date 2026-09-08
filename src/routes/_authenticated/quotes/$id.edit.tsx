import { createFileRoute, Link, useParams } from "@tanstack/react-router";
import { QuoteForm } from "@/features/quotes/QuoteForm";
import { Button } from "@/components/ui/button";
import { ArrowLeft } from "lucide-react";

export const Route = createFileRoute("/_authenticated/quotes/$id/edit")({
  component: () => {
    const { id } = useParams({ from: "/_authenticated/quotes/$id/edit" });
    return (
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <Button asChild variant="ghost" size="icon"><Link to="/quotes/$id" params={{ id }}><ArrowLeft className="h-4 w-4" /></Link></Button>
          <h1 className="text-2xl font-bold">Edit quote</h1>
        </div>
        <QuoteForm existingId={id} />
      </div>
    );
  },
});
