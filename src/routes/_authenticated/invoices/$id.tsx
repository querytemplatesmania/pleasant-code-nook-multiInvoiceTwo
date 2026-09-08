import { createFileRoute, Link, Outlet, useParams } from "@tanstack/react-router";

export const Route = createFileRoute("/_authenticated/invoices/$id")({
  component: () => <Outlet />,
});
