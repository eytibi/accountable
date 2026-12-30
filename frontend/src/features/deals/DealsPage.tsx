import { useMemo, useState } from "react";
import { DataTable, type Column } from "../../components/DataTable/DataTable";
import { defaultOrders } from "../../components/DataTable/table";
import { PageHeader } from "../../components/PageHeader";
import { QueryState } from "../../components/QueryState";
import { LateTag, StageTag } from "../../components/Tag";
import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { STAGE_KEYS, stageName } from "../../lib/stages";
import { useDeals, type Deal } from "./api";
import { DealForm } from "./DealForm";
import { DeleteDeal } from "./DeleteDeal";

export function CloseDate({ deal }: { deal: Pick<Deal, "close_date" | "late"> }) {
  return (
    <span className={`date-cell${deal.late ? " late" : ""}`}>
      <span className="mono">{formatDate(deal.close_date)}</span>
      {deal.late && <LateTag />}
    </span>
  );
}

const muted = <span className="muted">—</span>;

const columns: Column<Deal>[] = [
  { id: "name", header: "Name", value: (d) => d.name },
  {
    id: "organization",
    header: "Organization",
    value: (d) => d.organization?.name,
    cell: (d) => d.organization?.name ?? muted,
  },
  {
    id: "main_contact",
    header: "Main contact",
    value: (d) => d.main_contact?.name,
    cell: (d) => d.main_contact?.name ?? muted,
  },
  {
    id: "stage",
    header: "Stage",
    value: (d) => STAGE_KEYS.indexOf(d.stage),
    search: (d) => stageName(d.stage),
    cell: (d) => <StageTag stage={d.stage} />,
  },
  { id: "value", header: "Value", value: (d) => d.value, numeric: true, cell: (d) => formatMoney(d.value) },
  {
    id: "probability",
    header: "Probability",
    value: (d) => d.probability,
    numeric: true,
    cell: (d) => `${d.probability}%`,
  },
  {
    id: "expected",
    header: "Expected revenue",
    value: (d) => d.expected_revenue,
    numeric: true,
    cell: (d) => formatMoney(d.expected_revenue),
  },
  {
    id: "close_date",
    header: "Close date",
    value: (d) => d.close_date,
    searchable: false,
    cell: (d) => <CloseDate deal={d} />,
  },
];

export function DealsPage() {
  const query = useDeals();
  const [editing, setEditing] = useState<Deal | "new" | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const rows = useMemo(() => query.data ?? [], [query.data]);

  return (
    <main className="content">
      <PageHeader title="Deals" sub="Every potential sale, with its stage, value and close date." />
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() => (
          <DataTable
            label="Deals"
            rows={rows}
            columns={columns}
            defaultOrder={defaultOrders.byCloseDate}
            rowName={(d) => d.name}
            rowHref={(d) => `/deals/${d.id}`}
            onEdit={setEditing}
            onDelete={setDeleting}
            onAdd={() => setEditing("new")}
            addLabel="Add deal"
            searchPlaceholder="Search deals"
            emptyLine="No deals yet. Add the first one."
          />
        )}
      </QueryState>
      <DealForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        deal={editing === "new" ? null : editing}
      />
      <DeleteDeal target={deleting} onClose={() => setDeleting(null)} />
    </main>
  );
}
