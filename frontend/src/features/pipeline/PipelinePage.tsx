import { Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { Button } from "../../components/Button";
import { QueryState } from "../../components/QueryState";
import { formatMoney } from "../../lib/money";
import { probabilityFor, type StageKey } from "../../lib/stages";
import { useDeals } from "../deals/api";
import { DealForm } from "../deals/DealForm";
import { Board } from "./PipelineBoard";
import { boardTotals } from "./board";
import "./pipeline.css";

export function PipelinePage() {
  const query = useDeals();
  const deals = useMemo(() => query.data ?? [], [query.data]);
  const totals = boardTotals(deals);
  // No zeros before the deals have loaded.
  const shown = (value: string | number) => (query.data ? value : "—");
  const [adding, setAdding] = useState<StageKey | "any" | null>(null);

  return (
    <main className="content pipeline">
      <header className="summary" aria-label="Open pipeline">
        <h1>Pipeline</h1>
        <div className="s">
          <span className="l">Open deals</span>
          <span className="v" data-testid="board-count">
            {shown(totals.count)}
          </span>
        </div>
        <div className="s">
          <span className="l">Late</span>
          <span className="v late" data-testid="board-late">
            {shown(totals.late)}
          </span>
        </div>
        <div className="s">
          <span className="l">Total value</span>
          <span className="v" data-testid="board-value">
            {shown(formatMoney(totals.value))}
          </span>
        </div>
        <div className="s">
          <span className="l">Expected revenue</span>
          <span className="v" data-testid="board-expected">
            {shown(formatMoney(totals.expected))}
          </span>
        </div>
        <Button variant="primary" icon={<Plus size={16} aria-hidden />} onClick={() => setAdding("any")}>
          Add deal
        </Button>
      </header>
      <QueryState isPending={query.isPending} error={query.error} retry={() => query.refetch()}>
        {() => <Board deals={deals} onAdd={setAdding} />}
      </QueryState>
      <DealForm
        open={adding !== null}
        onOpenChange={(open) => !open && setAdding(null)}
        defaults={
          adding && adding !== "any" ? { stage: adding, probability: String(probabilityFor(adding)) } : undefined
        }
      />
    </main>
  );
}
