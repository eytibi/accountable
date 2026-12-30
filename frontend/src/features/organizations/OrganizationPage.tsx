import { ChevronLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "../../components/Button";
import { EmptyState } from "../../components/EmptyState";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { QueryState } from "../../components/QueryState";
import { useRecordId } from "../../components/RecordLinks";
import { StageTag, StatusTag } from "../../components/Tag";
import { formatDate } from "../../lib/dates";
import { formatMoney } from "../../lib/money";
import { ContactForm } from "../contacts/ContactForm";
import { DealForm } from "../deals/DealForm";
import { CloseDate } from "../deals/DealsPage";
import { useOrganization } from "./api";
import { DeleteOrganization } from "./DeleteOrganization";
import { OrganizationForm } from "./OrganizationForm";
import { websiteLabel } from "./OrganizationsPage";

/** R-PAGE-1: details, its contacts and its deals. */
export function OrganizationPage() {
  const id = useRecordId() ?? 0;
  const query = useOrganization(id);
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState<"contact" | "deal" | null>(null);
  const org = query.data;

  return (
    <main className="content">
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() =>
          org && (
            <>
              <PageHeader
                above={
                  <Link to="/organizations">
                    <ChevronLeft size={14} aria-hidden /> Organizations
                  </Link>
                }
                title={org.name}
                sub={org.industry ?? "No industry"}
                actions={
                  <>
                    <Button icon={<Pencil size={15} aria-hidden />} onClick={() => setEditing(true)}>
                      Edit
                    </Button>
                    <Button icon={<Trash2 size={15} aria-hidden />} onClick={() => setDeleting(true)}>
                      Delete
                    </Button>
                  </>
                }
              />
              <div className="record-grid">
                <Panel title="Details" labelledBy="details-title">
                  <dl className="details">
                    <dt>Website</dt>
                    <dd>
                      {org.website ? (
                        <a href={org.website} target="_blank" rel="noreferrer">
                          {websiteLabel(org.website)}
                        </a>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </dd>
                    <dt>Industry</dt>
                    <dd>{org.industry ?? <span className="muted">—</span>}</dd>
                    <dt>Notes</dt>
                    <dd style={{ whiteSpace: "pre-wrap" }}>{org.notes ?? <span className="muted">—</span>}</dd>
                    <dt>Added</dt>
                    <dd className="mono">{formatDate(org.created_at)}</dd>
                  </dl>
                </Panel>
                <div className="stack">
                  <Panel
                    title={`Contacts (${org.contacts.length})`}
                    labelledBy="org-contacts"
                    actions={
                      <Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => setAdding("contact")}>
                        Add contact
                      </Button>
                    }
                  >
                    {org.contacts.length ? (
                      <ul className="compact-list">
                        {org.contacts.map((c) => (
                          <li key={c.id}>
                            <div>
                              <Link to={`/contacts/${c.id}`}>{c.name}</Link>
                              <div className="meta">{c.job_title ?? c.email ?? ""}</div>
                            </div>
                            <StatusTag status={c.status} />
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState line="No contacts here yet." />
                    )}
                  </Panel>
                  <Panel
                    title={`Deals (${org.deals.length})`}
                    labelledBy="org-deals"
                    actions={
                      <Button size="sm" icon={<Plus size={14} aria-hidden />} onClick={() => setAdding("deal")}>
                        Add deal
                      </Button>
                    }
                  >
                    {org.deals.length ? (
                      <ul className="compact-list">
                        {org.deals.map((d) => (
                          <li key={d.id}>
                            <div>
                              <Link to={`/deals/${d.id}`}>{d.name}</Link>
                              <div className="meta">
                                <CloseDate deal={d} />
                              </div>
                            </div>
                            <div className="right">
                              <span className="mono">{formatMoney(d.value)}</span>
                              <StageTag stage={d.stage} />
                            </div>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <EmptyState line="No deals here yet." />
                    )}
                  </Panel>
                </div>
              </div>
              <OrganizationForm open={editing} onOpenChange={setEditing} organization={org} />
              <DeleteOrganization
                target={deleting ? org : null}
                onClose={() => setDeleting(false)}
                onDeleted={() => navigate("/organizations")}
              />
              <ContactForm
                open={adding === "contact"}
                onOpenChange={(open) => !open && setAdding(null)}
                defaults={{ organization_id: String(org.id) }}
              />
              <DealForm
                open={adding === "deal"}
                onOpenChange={(open) => !open && setAdding(null)}
                defaults={{ organization_id: String(org.id) }}
              />
            </>
          )
        }
      </QueryState>
    </main>
  );
}
