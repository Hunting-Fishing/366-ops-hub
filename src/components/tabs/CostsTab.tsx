import { useState } from 'react';
import { Calculator as CalcIcon, CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type {
  Currency,
  OpsCost,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
} from '../../lib/types';
import { formatMoney } from '../../lib/supabase';
import { callOpsApi } from '../../lib/opsApi';
import { computeCombinedTotals, convertCurrency } from '../../lib/finance';
import Calculator from '../Calculator';

interface CostsTabProps {
  project: OpsProject;
  allProjects: OpsProject[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  costs: OpsCost[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

export default function CostsTab({
  project,
  allProjects,
  tasks,
  sections,
  steps,
  costs,
  currentUser,
  onRefresh,
}: CostsTabProps) {
  const [showCalc, setShowCalc] = useState(true);
  const [showAdd, setShowAdd] = useState(false);

  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Permits');
  const [currency, setCurrency] = useState<Currency>(project.default_currency);
  const [amount, setAmount] = useState('');
  const [status, setStatus] = useState<'estimated' | 'paid'>('estimated');
  const [notes, setNotes] = useState('');

  const rate = Number(project.exchange_rate_php || 58);
  const totals = computeCombinedTotals(project, tasks, steps, costs);
  const altCurrency: Currency = project.default_currency === 'PHP' ? 'USD' : 'PHP';
  const altTotal = convertCurrency(totals.combined, project.default_currency, altCurrency, rate);

  const roadmapPriceItems = [
    ...tasks
      .filter((t) => t.fee_estimate != null && Number(t.fee_estimate) > 0)
      .map((t) => ({
        kind: 'task' as const,
        id: t.id,
        title: t.title,
        amount: Number(t.fee_estimate),
        currency: t.fee_currency || project.default_currency,
        paid: t.price_paid,
      })),
    ...steps
      .filter((st) => st.quote_price != null && Number(st.quote_price) > 0)
      .map((st) => ({
        kind: 'step' as const,
        id: st.id,
        title: st.title,
        amount: Number(st.quote_price),
        currency: st.quote_currency || project.default_currency,
        paid: st.price_paid,
      })),
  ];

  const handleQuickAddCost = (val: number) => {
    setAmount(String(val));
    setCurrency(project.default_currency);
    setShowAdd(true);
  };

  const handleCreateCost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    await callOpsApi('create_cost', {
      project_id: project.id,
      title: title.trim(),
      category: category.trim() || 'General',
      currency,
      amount: Number(amount) || 0,
      status,
      paid_by: status === 'paid' ? currentUser.display_name : null,
      paid_date: status === 'paid' ? new Date().toISOString().slice(0, 10) : null,
      notes: notes.trim(),
    });
    setTitle('');
    setAmount('');
    setNotes('');
    setShowAdd(false);
    await onRefresh();
  };

  const handleTogglePaid = async (c: OpsCost) => {
    const nextStatus = c.status === 'paid' ? 'estimated' : 'paid';
    await callOpsApi('update_cost', {
      id: c.id,
      status: nextStatus,
      paid_by: nextStatus === 'paid' ? currentUser.display_name : null,
      paid_date: nextStatus === 'paid' ? new Date().toISOString().slice(0, 10) : null,
    });
    await onRefresh();
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <div className="flex items-start justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Grand Total ({project.default_currency})
            </div>
            <div className="mt-0.5 text-[26px] font-bold leading-tight tabular-nums text-[#1C1C1E]">
              {formatMoney(totals.combined, project.default_currency)}
            </div>
            <div className="text-[12.5px] font-medium tabular-nums text-[#8E8E93]">
              ≈ {formatMoney(altTotal, altCurrency)} (₱{rate} / $1)
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowAdd(true)}
            className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
          >
            <Plus className="h-4 w-4" />
            <span>Add Cost</span>
          </button>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-3 border-t border-black/[0.06] pt-2.5 text-[13px]">
          <div>
            <div className="text-[#8E8E93]">Quoted / Estimated</div>
            <div className="font-bold tabular-nums text-[#FF9500]">
              {formatMoney(totals.quoted, project.default_currency)}
            </div>
          </div>
          <div>
            <div className="text-[#8E8E93]">Paid</div>
            <div className="font-bold tabular-nums text-[#248A3D]">
              {formatMoney(totals.paid, project.default_currency)}
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={() => setShowCalc((p) => !p)}
        className="flex h-11 w-full items-center justify-between rounded-2xl bg-white px-4 text-[14px] font-semibold text-[#1C1C1E] shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
      >
        <span className="flex items-center gap-2">
          <CalcIcon className="h-4 w-4 text-[#FF9500]" />
          <span>Linked Calculator</span>
        </span>
        <span className="text-[13px] font-semibold text-[#007AFF]">
          {showCalc ? 'Hide' : 'Show'}
        </span>
      </button>

      {showCalc && (
        <Calculator
          project={project}
          allProjects={allProjects}
          tasks={tasks}
          sections={sections}
          steps={steps}
          onQuickAddCost={handleQuickAddCost}
          onRefresh={onRefresh}
        />
      )}

      {roadmapPriceItems.length > 0 && (
        <div>
          <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            From Roadmap Lines ({roadmapPriceItems.length})
          </div>
          <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            {roadmapPriceItems.map((item) => (
              <div
                key={`${item.kind}-${item.id}`}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5"
              >
                <span className="truncate text-[14px] font-medium text-[#1C1C1E]">
                  {item.title}
                </span>
                <div className="flex shrink-0 items-center gap-2">
                  <span className="text-[14px] font-bold tabular-nums text-[#1C1C1E]">
                    {formatMoney(item.amount, item.currency)}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      await callOpsApi(item.kind === 'task' ? 'update_task' : 'update_step', {
                        id: item.id,
                        price_paid: !item.paid,
                      });
                      await onRefresh();
                    }}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      item.paid
                        ? 'bg-[#34C759]/15 text-[#248A3D]'
                        : 'bg-[#FF9500]/15 text-[#C93400]'
                    }`}
                  >
                    {item.paid ? 'Paid' : 'Quoted'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div>
        <div className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Additional Costs ({costs.length})
        </div>
        <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          {costs.length === 0 && (
            <div className="p-4 text-center text-[13px] text-[#8E8E93]">
              No standalone costs logged yet.
            </div>
          )}
          {costs.map((c) => (
            <div key={c.id} className="flex items-center justify-between gap-3 px-3.5 py-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <span className="truncate text-[14.5px] font-semibold text-[#1C1C1E]">
                    {c.title}
                  </span>
                  <span className="rounded bg-[#F2F2F7] px-1.5 py-0.5 text-[10px] font-medium text-[#8E8E93]">
                    {c.category}
                  </span>
                </div>
                {c.notes && <p className="mt-0.5 text-[12px] text-[#8E8E93]">{c.notes}</p>}
                {c.status === 'paid' && (
                  <div className="mt-0.5 text-[11px] font-semibold text-[#248A3D]">
                    ✓ Paid by {c.paid_by || 'Team'} · {c.paid_date}
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <span className="text-[14.5px] font-bold tabular-nums text-[#1C1C1E]">
                  {formatMoney(c.amount, c.currency)}
                </span>
                <button
                  type="button"
                  onClick={() => handleTogglePaid(c)}
                  className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-semibold ${
                    c.status === 'paid'
                      ? 'bg-[#34C759]/15 text-[#248A3D]'
                      : 'bg-[#FF9500]/15 text-[#C93400]'
                  }`}
                >
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{c.status === 'paid' ? 'Paid' : 'Pay'}</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Delete this cost item?')) return;
                    await callOpsApi('delete_cost', { id: c.id });
                    await onRefresh();
                  }}
                  className="p-1 text-[#C7C7CC] hover:text-[#FF3B30]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowAdd(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">New Cost</h2>
              <button
                type="button"
                disabled={!title.trim()}
                onClick={handleCreateCost}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleCreateCost} className="overflow-hidden rounded-2xl bg-white">
              <input
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Item (e.g. NWRB Filing Fee)"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="h-12 bg-white px-3 text-[16px] outline-none"
                >
                  <option value="PHP">PHP</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="Amount"
                  className="col-span-2 h-12 px-4 text-[16px] outline-none"
                />
              </div>
              <div className="grid grid-cols-2 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <input
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Category"
                  className="h-12 px-4 text-[16px] outline-none"
                />
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as 'estimated' | 'paid')}
                  className="h-12 bg-white px-3 text-[16px] outline-none"
                >
                  <option value="estimated">Estimated</option>
                  <option value="paid">Already Paid</option>
                </select>
              </div>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Notes"
                className="w-full px-4 py-3 text-[16px] outline-none"
              />
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
