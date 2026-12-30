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
import { formatMoney } from "../../lib/money";
import type { Activity } from "../activities/api";
import { DeleteActivity } from "../activities/DeleteActivity";
import { LogActivityForm } from "../activities/LogActivityForm";
import { Timeline } from "../activities/Timeline";
import { CloseDate } from "../deals/DealsPage";
import { useContact, useContactTimeline } from "./api";
import { ContactForm } from "./ContactForm";
import { DeleteContact } from "./DeleteContact";

/** R-PAGE-2: details, their organization, their deals and their timeline. */
export function ContactPage() {
  const id = useRecordId() ?? 0;
  const query = useContact(id);
  const timeline = useContactTimeline(id);
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState<Activity | "new" | null>(null);
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null);
  const contact = query.data;

  return (
    <main className="content">
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() =>
          contact && (
            <>
              <PageHeader
                above={
                  <Link to="/contacts">
                    <ChevronLeft size={14} aria-hidden /> Contacts
                  </Link>
                }
                title={contact.name}
                sub={
                  <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                    <StatusTag status={contact.status} />
                    {[contact.job_title, contact.organization?.name].filter(Boolean).join(" at ")}
                  </span>
                }
                actions={
                  <>
                    <Button variant="primary" icon={<Plus size={15} aria-hidden />} onClick={() => setLogging("new")}>
                      Log activity
                    </Button>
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
                <div className="stack">
                  <Panel title="Details" labelledBy="details-title">
                    <dl className="details">
                      <dt>Organization</dt>
                      <dd>
                        {contact.organization ? (
                          <Link to={`/organizations/${contact.organization.id}`}>{contact.organization.name}</Link>
                        ) : (
                          <span className="muted">No organization</span>
                        )}
                      </dd>
                      <dt>Job title</dt>
                      <dd>{contact.job_title ?? <span className="muted">—</span>}</dd>
                      <dt>Email</dt>
                      <dd>
                        {contact.email ? (
                          <a href={`mailto:${contact.email}`}>{contact.email}</a>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </dd>
                      <dt>Phone</dt>
                      <dd className="mono">{contact.phone ?? <span className="muted">—</span>}</dd>
                    </dl>
                  </Panel>
                  <Panel title={`Deals (${contact.deals.length})`} hint="As main contact" labelledBy="contact-deals">
                    {contact.deals.length ? (
                      <ul className="compact-list">
                        {contact.deals.map((d) => (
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
                      <EmptyState line="Not the main contact on any deal." />
                    )}
                  </Panel>
                </div>
                <Panel title="Timeline" labelledBy="timeline-title">
                  <QueryState isPending={timeline.isPending} error={timeline.error} retry={() => timeline.refetch()}>
                    {() => (
                      <Timeline
                        activities={timeline.data ?? []}
                        context="contact"
                        onEdit={setLogging}
                        onDelete={setDeletingActivity}
                        emptyLine="No activities yet. Log the first call."
                      />
                    )}
                  </QueryState>
                </Panel>
              </div>
              <ContactForm open={editing} onOpenChange={setEditing} contact={contact} />
              <DeleteContact
                target={deleting ? contact : null}
                onClose={() => setDeleting(false)}
                onDeleted={() => navigate("/contacts")}
              />
              <LogActivityForm
                open={logging !== null}
                onOpenChange={(open) => !open && setLogging(null)}
                activity={logging === "new" ? null : logging}
                context={{ kind: "contact", id: contact.id, name: contact.name, deals: contact.deals }}
              />
              <DeleteActivity target={deletingActivity} onClose={() => setDeletingActivity(null)} />
            </>
          )
        }
      </QueryState>
    </main>
  );
}
