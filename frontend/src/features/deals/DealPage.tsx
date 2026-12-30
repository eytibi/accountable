import { ChevronLeft, Pencil, Plus, Trophy, Trash2, XCircle } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { errorMessage } from "../../api/client";
import { Button } from "../../components/Button";
import { PageHeader } from "../../components/PageHeader";
import { Panel } from "../../components/Panel";
import { QueryState } from "../../components/QueryState";
import { useRecordId } from "../../components/RecordLinks";
import { StageTag } from "../../components/Tag";
import { useToast } from "../../components/Toast";
import { formatMoney } from "../../lib/money";
import { OPEN_STAGES, stageName, type StageKey } from "../../lib/stages";
import type { Activity } from "../activities/api";
import { DeleteActivity } from "../activities/DeleteActivity";
import { LogActivityForm } from "../activities/LogActivityForm";
import { Timeline } from "../activities/Timeline";
import { useDeal, useDealTimeline, useSaveDeal } from "./api";
import { CloseDate } from "./DealsPage";
import { DealForm } from "./DealForm";
import { DeleteDeal } from "./DeleteDeal";

/** R-PAGE-3: details, links, the one-click stage control and the timeline. */
export function DealPage() {
  const id = useRecordId() ?? 0;
  const query = useDeal(id);
  const timeline = useDealTimeline(id);
  const save = useSaveDeal();
  const toast = useToast();
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [logging, setLogging] = useState<Activity | "new" | null>(null);
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null);
  const deal = query.data;

  function changeStage(stage: StageKey) {
    if (!deal || stage === deal.stage) return;
    save.mutate(
      { id: deal.id, data: { stage } },
      {
        onSuccess: () =>
          toast.success(
            stage === "won"
              ? "Deal marked won"
              : stage === "lost"
                ? "Deal marked lost"
                : `Moved to ${stageName(stage)}`,
          ),
        onError: (error) => toast.error(errorMessage(error)),
      },
    );
  }

  return (
    <main className="content">
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() =>
          deal && (
            <>
              <PageHeader
                above={
                  <Link to="/deals">
                    <ChevronLeft size={14} aria-hidden /> Deals
                  </Link>
                }
                title={deal.name}
                sub={
                  <span style={{ display: "inline-flex", gap: 10, alignItems: "center" }}>
                    <StageTag stage={deal.stage} />
                    {deal.organization?.name ?? "No organization"}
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
                    <div className="figures">
                      <div>
                        <div className="l">Value</div>
                        <div className="v" data-testid="deal-value">
                          {formatMoney(deal.value)}
                        </div>
                      </div>
                      <div>
                        <div className="l">Probability</div>
                        <div className="v" data-testid="deal-probability">
                          {deal.probability}%
                        </div>
                      </div>
                      <div>
                        <div className="l">Expected revenue</div>
                        <div className="v" data-testid="deal-expected">
                          {formatMoney(deal.expected_revenue)}
                        </div>
                      </div>
                    </div>
                    <dl className="details">
                      <dt>Stage</dt>
                      <dd>
                        <StageTag stage={deal.stage} />
                      </dd>
                      <dt>{deal.open ? "Close date" : "Closed on"}</dt>
                      <dd data-testid="deal-close-date">
                        <CloseDate deal={deal} />
                      </dd>
                      <dt>Organization</dt>
                      <dd>
                        {deal.organization ? (
                          <Link to={`/organizations/${deal.organization.id}`}>{deal.organization.name}</Link>
                        ) : (
                          <span className="muted">No organization</span>
                        )}
                      </dd>
                      <dt>Main contact</dt>
                      <dd>
                        {deal.main_contact ? (
                          <Link to={`/contacts/${deal.main_contact.id}`}>{deal.main_contact.name}</Link>
                        ) : (
                          <span className="muted">No main contact</span>
                        )}
                      </dd>
                    </dl>
                  </Panel>
                  <Panel title="Stage" labelledBy="stage-title">
                    <div className="stage-control" role="group" aria-label="Change stage">
                      {OPEN_STAGES.map((s) => (
                        <button
                          key={s}
                          type="button"
                          aria-pressed={deal.stage === s}
                          disabled={save.isPending}
                          onClick={() => changeStage(s)}
                        >
                          {stageName(s)}
                        </button>
                      ))}
                      <button
                        type="button"
                        aria-pressed={deal.stage === "won"}
                        disabled={save.isPending}
                        onClick={() => changeStage("won")}
                        style={{ background: "var(--sea-green)", color: "var(--on-fill)" }}
                      >
                        <Trophy size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 5 }} />
                        Mark won
                      </button>
                      <button
                        type="button"
                        aria-pressed={deal.stage === "lost"}
                        disabled={save.isPending}
                        onClick={() => changeStage("lost")}
                        style={{ background: "var(--raspberry-fill)", color: "var(--white)" }}
                      >
                        <XCircle size={13} aria-hidden style={{ verticalAlign: -2, marginRight: 5 }} />
                        Mark lost
                      </button>
                    </div>
                  </Panel>
                </div>
                <Panel title="Timeline" labelledBy="timeline-title">
                  <QueryState isPending={timeline.isPending} error={timeline.error} retry={() => timeline.refetch()}>
                    {() => (
                      <Timeline
                        activities={timeline.data ?? []}
                        context="deal"
                        onEdit={setLogging}
                        onDelete={setDeletingActivity}
                        emptyLine="No activities yet. Log the first call."
                      />
                    )}
                  </QueryState>
                </Panel>
              </div>
              <DealForm open={editing} onOpenChange={setEditing} deal={deal} />
              <DeleteDeal
                target={deleting ? deal : null}
                onClose={() => setDeleting(false)}
                onDeleted={() => navigate("/deals")}
              />
              <LogActivityForm
                open={logging !== null}
                onOpenChange={(open) => !open && setLogging(null)}
                activity={logging === "new" ? null : logging}
                context={{
                  kind: "deal",
                  id: deal.id,
                  name: deal.name,
                  organizationId: deal.organization?.id ?? null,
                  mainContactId: deal.main_contact?.id ?? null,
                }}
              />
              <DeleteActivity target={deletingActivity} onClose={() => setDeletingActivity(null)} />
            </>
          )
        }
      </QueryState>
    </main>
  );
}
