import { useMemo, useState } from "react";
import { DataTable, type Column } from "../../components/DataTable/DataTable";
import { defaultOrders } from "../../components/DataTable/table";
import { PageHeader } from "../../components/PageHeader";
import { QueryState } from "../../components/QueryState";
import { StatusTag } from "../../components/Tag";
import { STATUSES, statusName, type ContactStatus } from "../../lib/stages";
import { useContacts, type Contact } from "./api";
import { ContactForm } from "./ContactForm";
import { DeleteContact } from "./DeleteContact";

const STATUS_ORDER: Record<ContactStatus, number> = { lead: 0, qualified: 1, customer: 2 };

const columns: Column<Contact>[] = [
  { id: "name", header: "Name", value: (c) => c.name },
  {
    id: "status",
    header: "Status",
    value: (c) => STATUS_ORDER[c.status],
    search: (c) => statusName(c.status),
    cell: (c) => <StatusTag status={c.status} />,
  },
  {
    id: "organization",
    header: "Organization",
    value: (c) => c.organization?.name,
    cell: (c) => c.organization?.name ?? <span className="muted">—</span>,
  },
  {
    id: "job_title",
    header: "Job title",
    value: (c) => c.job_title,
    cell: (c) => c.job_title ?? <span className="muted">—</span>,
  },
  { id: "email", header: "Email", value: (c) => c.email, cell: (c) => c.email ?? <span className="muted">—</span> },
  {
    id: "phone",
    header: "Phone",
    value: (c) => c.phone,
    cell: (c) => (c.phone ? <span className="mono">{c.phone}</span> : <span className="muted">—</span>),
  },
];

type Filter = ContactStatus | "all";

export function ContactsPage() {
  const query = useContacts();
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Contact | "new" | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const all = useMemo(() => query.data ?? [], [query.data]);
  const rows = useMemo(() => (filter === "all" ? all : all.filter((c) => c.status === filter)), [all, filter]);
  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: all.length, lead: 0, qualified: 0, customer: 0 };
    for (const c of all) result[c.status] += 1;
    return result;
  }, [all]);

  const chips: { key: Filter; name: string }[] = [{ key: "all", name: "All" }, ...STATUSES];

  return (
    <main className="content">
      <PageHeader title="Contacts" sub="The people you deal with: leads, qualified contacts and customers." />
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() => (
          <DataTable
            label="Contacts"
            rows={rows}
            columns={columns}
            defaultOrder={defaultOrders.byName}
            rowName={(c) => c.name}
            rowHref={(c) => `/contacts/${c.id}`}
            onEdit={setEditing}
            onDelete={setDeleting}
            onAdd={() => setEditing("new")}
            addLabel="Add contact"
            searchPlaceholder="Search contacts"
            emptyLine="No contacts yet. Add the first one."
            filterActive={filter !== "all"}
            onClearFilter={() => setFilter("all")}
            toolbar={
              <div className="chips" role="group" aria-label="Filter by status">
                {chips.map((chip) => (
                  <button
                    key={chip.key}
                    type="button"
                    className="chip"
                    aria-pressed={filter === chip.key}
                    onClick={() => setFilter(chip.key)}
                  >
                    {chip.name}
                    <span className="count">{counts[chip.key]}</span>
                  </button>
                ))}
              </div>
            }
          />
        )}
      </QueryState>
      <ContactForm
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        contact={editing === "new" ? null : editing}
      />
      <DeleteContact target={deleting} onClose={() => setDeleting(null)} />
    </main>
  );
}
