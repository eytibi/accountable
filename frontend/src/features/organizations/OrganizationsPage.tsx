import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { DataTable, type Column } from "../../components/DataTable/DataTable";
import { defaultOrders } from "../../components/DataTable/table";
import { PageHeader } from "../../components/PageHeader";
import { QueryState } from "../../components/QueryState";
import { formatMoney } from "../../lib/money";
import { useOrganizations, type OrganizationRow } from "./api";
import { DeleteOrganization } from "./DeleteOrganization";
import { OrganizationForm } from "./OrganizationForm";

export function websiteLabel(url: string) {
  return url.replace(/^https?:\/\//, "").replace(/\/$/, "");
}

const columns: Column<OrganizationRow>[] = [
  { id: "name", header: "Name", value: (o) => o.name },
  { id: "industry", header: "Industry", value: (o) => o.industry, cell: (o) => o.industry ?? <span className="muted">—</span> },
  {
    id: "website",
    header: "Website",
    value: (o) => o.website,
    cell: (o) =>
      o.website ? (
        <a href={o.website} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
          {websiteLabel(o.website)}
        </a>
      ) : (
        <span className="muted">—</span>
      ),
  },
  { id: "contacts", header: "Contacts", value: (o) => o.contact_count, numeric: true },
  { id: "open_deals", header: "Open deals", value: (o) => o.open_deal_count, numeric: true },
  { id: "open_value", header: "Open pipeline", value: (o) => o.open_value, numeric: true, cell: (o) => formatMoney(o.open_value) },
];

export function OrganizationsPage() {
  const query = useOrganizations();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<OrganizationRow | "new" | null>(null);
  const [deleting, setDeleting] = useState<OrganizationRow | null>(null);
  const rows = useMemo(() => query.data ?? [], [query.data]);

  return (
    <main className="content">
      <PageHeader title="Organizations" sub="The companies you do business with." />
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() => (
          <DataTable
            label="Organizations"
            rows={rows}
            columns={columns}
            defaultOrder={defaultOrders.byName}
            rowName={(o) => o.name}
            onOpen={(o) => navigate(`/organizations/${o.id}`)}
            onEdit={setEditing}
            onDelete={setDeleting}
            onAdd={() => setEditing("new")}
            addLabel="Add organization"
            searchPlaceholder="Search organizations"
            emptyLine="No organizations yet. Add the first one."
          />
        )}
      </QueryState>
      <OrganizationForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        organization={editing === "new" ? null : editing}
      />
      <DeleteOrganization target={deleting} onClose={() => setDeleting(null)} />
    </main>
  );
}
