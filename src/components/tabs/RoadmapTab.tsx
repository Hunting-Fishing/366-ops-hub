import { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileText,
  Info,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Receipt,
  Trash2,
} from 'lucide-react';
import type {
  Currency,
  OpsCost,
  OpsFile,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
  TaskCategory,
} from '../../lib/types';
import { formatMoney, formatShortDate, OPS_BUCKET, supabase } from '../../lib/supabase';
import { callOpsApi } from '../../lib/opsApi';
import { computeCombinedTotals, convertCurrency } from '../../lib/finance';
import ItemDetailSheet, { type LineTarget } from '../ItemDetailSheet';

interface RoadmapTabProps {
  project: OpsProject;
  locations: OpsLocation[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  costs: OpsCost[];
  files: OpsFile[];
  currentUser: OpsTeamMember;
  onOpenReceiptsTab: () => void;
  onRefresh: () => Promise<void>;
}

const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function RoadmapTab({
  project,
  locations,
  tasks,
  sections,
  steps,
  costs,
  files,
  currentUser,
  onOpenReceiptsTab,
  onRefresh,
}: RoadmapTabProps) {
  const [selectedLocId, setSelectedLocId] = useState<string>('all');
  const [expandedTasks, setExpandedTasks] = useState<Record<string, boolean>>({});
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({});
  const [detailTarget, setDetailTarget] = useState<LineTarget | null>(null);
  const [showQuickReceipts, setShowQuickReceipts] = useState(false);

  // Add/Edit Location Modal
  const [locModalOpen, setLocModalOpen] = useState(false);
  const [editingLoc, setEditingLoc] = useState<OpsLocation | null>(null);
  const [lName, setLName] = useState('');
  const [lCity, setLCity] = useState('');
  const [lAddress, setLAddress] = useState('');
  const [lMapsUrl, setLMapsUrl] = useState('');
  const [lDays, setLDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [lHours, setLHours] = useState('8:00 AM - 5:00 PM');
  const [lPhone, setLPhone] = useState('');
  const [lSort, setLSort] = useState('1');
  const [lNotes, setLNotes] = useState('');

  // Quick Add Task/Permit Modal (location-first)
  const [addTaskOpen, setAddTaskOpen] = useState(false);
  const [tLocationId, setTLocationId] = useState<string>('');
  const [tTitle, setTTitle] = useState('');
  const [tCategory, setTCategory] = useState<TaskCategory>('permit');
  const [tPrice, setTPrice] = useState('');
  const [tCurrency, setTCurrency] = useState<Currency>(project.default_currency);
  const [tPerson, setTPerson] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tNotes, setTNotes] = useState('');
  const [tDefaultSections, setTDefaultSections] = useState(true);

  const [stepDrafts, setStepDrafts] = useState<Record<string, string>>({});
  const [addingSectionTaskId, setAddingSectionTaskId] = useState<string | null>(null);
  const [newSectionTitle, setNewSectionTitle] = useState('');

  // Quick Receipts state
  const [quickUrls, setQuickUrls] = useState<Record<string, string>>({});
  const [quickUploading, setQuickUploading] = useState(false);

  const orderedLocations = [...locations].sort((a, b) => a.sort_order - b.sort_order);
  const totals = computeCombinedTotals(project, tasks, steps, costs);
  const altCurrency: Currency = project.default_currency === 'PHP' ? 'USD' : 'PHP';
  const altTotal = convertCurrency(
    totals.combined,
    project.default_currency,
    altCurrency,
    project.exchange_rate_php
  );
  const doneTaskCount = tasks.filter((t) => t.is_completed).length;

  const receiptFiles = files.filter(
    (f) => f.doc_tag === 'receipt' || f.doc_tag === 'quote' || f.file_type === 'photo'
  );

  useEffect(() => {
    if (!showQuickReceipts || receiptFiles.length === 0) return;
    let active = true;
    const load = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        receiptFiles.slice(0, 20).map(async (f) => {
          const { data } = await supabase.storage
            .from(OPS_BUCKET)
            .createSignedUrl(f.storage_path, 3600);
          if (data?.signedUrl) next[f.id] = data.signedUrl;
        })
      );
      if (active) setQuickUrls(next);
    };
    load();
    return () => {
      active = false;
    };
  }, [showQuickReceipts, files]);

  const openNewLocationModal = () => {
    setEditingLoc(null);
    setLName('');
    setLCity('');
    setLAddress('');
    setLMapsUrl('');
    setLDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setLHours('8:00 AM - 5:00 PM');
    setLPhone('');
    setLSort(String(locations.length + 1));
    setLNotes('');
    setLocModalOpen(true);
  };

  const openEditLocationModal = (loc: OpsLocation) => {
    setEditingLoc(loc);
    setLName(loc.name);
    setLCity(loc.city || '');
    setLAddress(loc.address || '');
    setLMapsUrl(loc.maps_url || '');
    setLDays(loc.open_days || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setLHours(loc.open_hours || '8:00 AM - 5:00 PM');
    setLPhone(loc.phone || '');
    setLSort(String(loc.sort_order || 1));
    setLNotes(loc.notes || '');
    setLocModalOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lName.trim()) return;
    const payload = {
      project_id: project.id,
      name: lName.trim(),
      city: lCity.trim(),
      address: lAddress.trim(),
      maps_url: lMapsUrl.trim(),
      open_days: lDays,
      open_hours: lHours.trim(),
      phone: lPhone.trim(),
      notes: lNotes.trim(),
      sort_order: Number(lSort) || 1,
    };
    if (editingLoc) {
      await callOpsApi('update_location', { id: editingLoc.id, ...payload });
    } else {
      await callOpsApi('create_location', payload);
    }
    setLocModalOpen(false);
    await onRefresh();
  };

  const handleDeleteLocation = async () => {
    if (!editingLoc) return;
    if (!window.confirm(`Remove "${editingLoc.name}"? Linked tasks will move to General.`)) return;
    await callOpsApi('delete_location', { id: editingLoc.id });
    if (selectedLocId === editingLoc.id) setSelectedLocId('all');
    setLocModalOpen(false);
    await onRefresh();
  };

  const openAddTaskForLocation = (locId: string) => {
    setTLocationId(locId);
    setTTitle('');
    setTCategory('permit');
    setTPrice('');
    setTCurrency(project.default_currency);
    setTPerson('');
    setTPhone('');
    setTNotes('');
    setTDefaultSections(true);
    setAddTaskOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    const res = await callOpsApi<{ task?: OpsTask }>('create_task', {
      project_id: project.id,
      location_id: tLocationId || null,
      title: tTitle.trim(),
      category: tCategory,
      fee_estimate: tPrice.trim() ? Number(tPrice) : null,
      fee_currency: tCurrency,
      contact_name: tPerson.trim(),
      contact_phone: tPhone.trim(),
      notes: tNotes.trim(),
      sort_order: tasks.length + 1,
      create_default_sections: tDefaultSections,
    });
    if (res.task?.id && tDefaultSections) {
      setExpandedTasks((prev) => ({ ...prev, [res.task!.id]: true }));
    }
    setAddTaskOpen(false);
    await onRefresh();
  };

  const handleToggleTaskComplete = async (task: OpsTask) => {
    const nextDone = !task.is_completed;
    await callOpsApi('update_task', {
      id: task.id,
      is_completed: nextDone,
      status: nextDone ? 'done' : 'open',
      completed_by: nextDone ? currentUser.display_name : null,
      completed_at: nextDone ? new Date().toISOString() : null,
    });
    await onRefresh();
  };

  const handleToggleStepComplete = async (step: OpsTaskStep) => {
    const nextDone = !step.is_completed;
    await callOpsApi('update_step', {
      id: step.id,
      is_completed: nextDone,
      completed_by: nextDone ? currentUser.display_name : null,
      completed_at: nextDone ? new Date().toISOString() : null,
    });
    await onRefresh();
  };

  const handleAddSection = async (taskId: string) => {
    if (!newSectionTitle.trim()) return;
    const existing = sections.filter((s) => s.task_id === taskId).length;
    await callOpsApi('create_section', {
      task_id: taskId,
      project_id: project.id,
      title: newSectionTitle.trim(),
      sort_order: existing + 1,
    });
    setNewSectionTitle('');
    setAddingSectionTaskId(null);
    await onRefresh();
  };

  const handleAddStep = async (sectionId: string, parentLocId: string | null) => {
    const title = (stepDrafts[sectionId] || '').trim();
    if (!title) return;
    const existing = steps.filter((s) => s.section_id === sectionId).length;
    await callOpsApi('create_step', {
      section_id: sectionId,
      project_id: project.id,
      location_id: parentLocId,
      title,
      quote_currency: project.default_currency,
      sort_order: existing + 1,
    });
    setStepDrafts((prev) => ({ ...prev, [sectionId]: '' }));
    await onRefresh();
  };

  const handleQuickSnapReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setQuickUploading(true);
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${project.id}/${Date.now()}_${safeName}`;
    const { error: upErr } = await supabase.storage
      .from(OPS_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });
    if (!upErr) {
      await callOpsApi('create_file', {
        project_id: project.id,
        location_id: selectedLocId !== 'all' && selectedLocId !== 'general' ? selectedLocId : null,
        doc_tag: 'receipt',
        file_name: file.name,
        storage_path: storagePath,
        file_type: file.type.startsWith('image/') ? 'photo' : 'document',
        mime_type: file.type || '',
        size_bytes: file.size || 0,
        uploaded_by: currentUser.display_name,
        notes: 'Quick receipt upload',
      });
      await onRefresh();
    }
    setQuickUploading(false);
  };

  const formatDaysShort = (days: string[]) => {
    if (!days || days.length === 0) return 'Hours unset';
    if (days.length === 7) return 'Daily';
    if (
      days.length === 5 &&
      ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].every((d) => days.includes(d))
    ) {
      return 'Mon–Fri';
    }
    return days.join(' ');
  };

  const getMapHref = (loc: OpsLocation) => {
    if (loc.maps_url) return loc.maps_url;
    if (!loc.address) return null;
    if (/^https?:\/\//i.test(loc.address)) return loc.address;
    return `https://maps.google.com/?q=${encodeURIComponent(`${loc.address} ${loc.city}`)}`;
  };

  const getTaskSubtotal = (task: OpsTask): number => {
    const target = project.default_currency;
    const rate = project.exchange_rate_php;
    let sum = 0;
    if (task.fee_estimate != null) {
      sum += convertCurrency(task.fee_estimate, task.fee_currency || target, target, rate);
    }
    const taskSecIds = sections.filter((s) => s.task_id === task.id).map((s) => s.id);
    for (const st of steps) {
      if (taskSecIds.includes(st.section_id) && st.quote_price != null) {
        sum += convertCurrency(st.quote_price, st.quote_currency || target, target, rate);
      }
    }
    return sum;
  };

  const getSectionSubtotal = (sectionId: string): number => {
    const target = project.default_currency;
    const rate = project.exchange_rate_php;
    return steps
      .filter((st) => st.section_id === sectionId && st.quote_price != null)
      .reduce(
        (acc, st) =>
          acc + convertCurrency(Number(st.quote_price), st.quote_currency || target, target, rate),
        0
      );
  };

  const getLocationSubtotal = (locTasks: OpsTask[]): number =>
    locTasks.reduce((sum, t) => sum + getTaskSubtotal(t), 0);

  const generalTasks = tasks
    .filter((t) => !t.location_id || !orderedLocations.some((l) => l.id === t.location_id))
    .sort((a, b) => a.sort_order - b.sort_order);

  const visibleLocations =
    selectedLocId === 'all'
      ? orderedLocations
      : selectedLocId === 'general'
        ? []
        : orderedLocations.filter((l) => l.id === selectedLocId);

  const showGeneralGroup =
    selectedLocId === 'general' || (selectedLocId === 'all' && generalTasks.length > 0);

  const renderTaskGroup = (
    groupKey: string,
    loc: OpsLocation | null,
    stopNumber: number | null,
    groupTasks: OpsTask[]
  ) => {
    const locSubtotal = getLocationSubtotal(groupTasks);
    const mapHref = loc ? getMapHref(loc) : null;

    return (
      <section key={groupKey} className="space-y-1.5">
        {/* Compact iOS Grouped Header */}
        <div className="flex items-center justify-between gap-2 px-1">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {stopNumber !== null && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#007AFF] text-[11px] font-bold text-white">
                  {stopNumber}
                </span>
              )}
              <span className="truncate text-[13px] font-bold text-[#1C1C1E]">
                {loc ? loc.name : 'General / Unassigned'}
              </span>
              {loc?.city && (
                <span className="truncate text-[12px] font-medium text-[#8E8E93]">
                  · {loc.city}
                </span>
              )}
            </div>
            {loc && (
              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-[#8E8E93]">
                <span className="font-medium text-[#248A3D]">
                  {formatDaysShort(loc.open_days)}
                </span>
                {loc.open_hours && <span>{loc.open_hours}</span>}
              </div>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {locSubtotal > 0 && (
              <span className="mr-1 text-[12px] font-bold tabular-nums text-[#1C1C1E]">
                {formatMoney(locSubtotal, project.default_currency)}
              </span>
            )}
            {mapHref && (
              <a
                href={mapHref}
                target="_blank"
                rel="noreferrer"
                title="Open Maps / Portal"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#007AFF] shadow-sm"
              >
                <MapPin className="h-3.5 w-3.5" />
              </a>
            )}
            {loc?.phone && (
              <a
                href={`tel:${loc.phone}`}
                title={`Call ${loc.phone}`}
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#248A3D] shadow-sm"
              >
                <Phone className="h-3.5 w-3.5" />
              </a>
            )}
            {loc && (
              <button
                type="button"
                onClick={() => openEditLocationModal(loc)}
                title="Edit Stop"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-[#8E8E93] shadow-sm"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Compact iOS Hairline Grouped List */}
        <div className="divide-y divide-black/[0.07] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
          {groupTasks.length === 0 && (
            <div className="px-3.5 py-3 text-[13px] text-[#8E8E93]">
              No requirements linked to this stop yet.
            </div>
          )}

          {groupTasks.map((task) => {
            const isOpen = !!expandedTasks[task.id];
            const taskSections = sections
              .filter((s) => s.task_id === task.id)
              .sort((a, b) => a.sort_order - b.sort_order);
            const taskFilesCount = files.filter((f) => f.task_id === task.id).length;
            const taskTotal = getTaskSubtotal(task);
            const displayPrice =
              task.fee_estimate != null
                ? formatMoney(task.fee_estimate, task.fee_currency || project.default_currency)
                : taskTotal > 0
                  ? formatMoney(taskTotal, project.default_currency)
                  : null;

            return (
              <div key={task.id}>
                {/* Main Task / Permit Line */}
                <div className="flex items-center gap-2.5 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => handleToggleTaskComplete(task)}
                    aria-label="Toggle task complete"
                    className={`flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition ${
                      task.is_completed
                        ? 'border-[#34C759] bg-[#34C759] text-white'
                        : 'border-[#C7C7CC] bg-white'
                    }`}
                  >
                    {task.is_completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedTasks((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                    }
                    className="min-w-0 flex-1 text-left"
                  >
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`truncate text-[14.5px] font-semibold ${
                          task.is_completed ? 'text-[#8E8E93] line-through' : 'text-[#1C1C1E]'
                        }`}
                      >
                        {task.title}
                      </span>
                      {task.category === 'permit' && (
                        <span className="shrink-0 rounded bg-[#FF9500]/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#C93400]">
                          Permit
                        </span>
                      )}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[#8E8E93]">
                      {task.is_completed && task.completed_at && (
                        <span className="font-semibold text-[#248A3D]">
                          ✓ {task.completed_by || 'Team'} · {formatShortDate(task.completed_at)}
                        </span>
                      )}
                      {task.contact_name && <span>👤 {task.contact_name}</span>}
                      {task.contact_phone && (
                        <a
                          href={`tel:${task.contact_phone}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-medium text-[#007AFF]"
                        >
                          📞 {task.contact_phone}
                        </a>
                      )}
                      {task.notes && <span className="truncate max-w-[160px]">📝 {task.notes}</span>}
                      {taskFilesCount > 0 && (
                        <span className="font-medium text-[#007AFF]">🧾 {taskFilesCount}</span>
                      )}
                    </div>
                  </button>

                  {/* Right Price + Side Note (i) + Expand Chevron */}
                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setDetailTarget({ kind: 'task', item: task })}
                      className={`rounded-lg px-2 py-1 text-[12.5px] font-semibold tabular-nums ${
                        displayPrice
                          ? task.price_paid
                            ? 'bg-[#34C759]/15 text-[#248A3D]'
                            : 'bg-[#F2F2F7] text-[#1C1C1E]'
                          : 'bg-[#F2F2F7] text-[#007AFF]'
                      }`}
                    >
                      {displayPrice || '+$'}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDetailTarget({ kind: 'task', item: task })}
                      aria-label="Open side note and details"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[#007AFF] active:bg-[#007AFF]/10"
                    >
                      <Info className="h-[17px] w-[17px]" />
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedTasks((prev) => ({ ...prev, [task.id]: !prev[task.id] }))
                      }
                      aria-label="Expand sections"
                      className="flex h-7 w-6 items-center justify-center text-[#C7C7CC]"
                    >
                      {isOpen ? (
                        <ChevronDown className="h-4 w-4 text-[#8E8E93]" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expandable Sections (Section 1 / Section 2 / Section 3) */}
                {isOpen && (
                  <div className="border-t border-black/[0.06] bg-[#F9F9FB]">
                    {taskSections.map((sec) => {
                      const secSteps = steps
                        .filter((st) => st.section_id === sec.id)
                        .sort((a, b) => a.sort_order - b.sort_order);
                      const secSub = getSectionSubtotal(sec.id);
                      const secOpen = expandedSections[sec.id] !== false;

                      return (
                        <div key={sec.id} className="border-b border-black/[0.06] last:border-b-0">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSections((prev) => ({
                                ...prev,
                                [sec.id]: prev[sec.id] === false,
                              }))
                            }
                            className="flex w-full items-center justify-between gap-2 bg-[#F2F2F7]/80 px-3 py-1.5 text-left"
                          >
                            <span className="truncate text-[12px] font-semibold text-[#3C3C43]">
                              {sec.title}
                            </span>
                            <div className="flex shrink-0 items-center gap-2">
                              {secSub > 0 && (
                                <span className="text-[11.5px] font-bold tabular-nums text-[#1C1C1E]">
                                  {formatMoney(secSub, project.default_currency)}
                                </span>
                              )}
                              <span className="text-[11px] font-medium tabular-nums text-[#8E8E93]">
                                {secSteps.filter((s) => s.is_completed).length}/{secSteps.length}
                              </span>
                            </div>
                          </button>

                          {secOpen && (
                            <div className="divide-y divide-black/[0.05] bg-white">
                              {secSteps.map((st) => {
                                const stepFilesCount = files.filter(
                                  (f) => f.step_id === st.id
                                ).length;
                                return (
                                  <div
                                    key={st.id}
                                    className="flex items-center gap-2.5 py-2 pl-5 pr-3"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => handleToggleStepComplete(st)}
                                      className={`flex h-[19px] w-[19px] shrink-0 items-center justify-center rounded-full border-2 ${
                                        st.is_completed
                                          ? 'border-[#34C759] bg-[#34C759] text-white'
                                          : 'border-[#C7C7CC] bg-white'
                                      }`}
                                    >
                                      {st.is_completed && <Check className="h-3 w-3 stroke-[3]" />}
                                    </button>

                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDetailTarget({
                                          kind: 'step',
                                          item: st,
                                          parentTask: task,
                                        })
                                      }
                                      className="min-w-0 flex-1 text-left"
                                    >
                                      <div
                                        className={`text-[13.5px] leading-snug ${
                                          st.is_completed
                                            ? 'text-[#8E8E93] line-through'
                                            : 'text-[#1C1C1E]'
                                        }`}
                                      >
                                        {st.title}
                                      </div>
                                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[10.5px] text-[#8E8E93]">
                                        {st.is_completed && st.completed_at && (
                                          <span className="font-semibold text-[#248A3D]">
                                            ✓ {st.completed_by || 'Team'} ·{' '}
                                            {formatShortDate(st.completed_at)}
                                          </span>
                                        )}
                                        {st.contact_name && <span>👤 {st.contact_name}</span>}
                                        {st.contact_phone && (
                                          <span className="text-[#007AFF]">
                                            📞 {st.contact_phone}
                                          </span>
                                        )}
                                        {st.notes && <span className="truncate max-w-[140px]">📝 {st.notes}</span>}
                                        {stepFilesCount > 0 && (
                                          <span className="text-[#007AFF]">🧾 {stepFilesCount}</span>
                                        )}
                                      </div>
                                    </button>

                                    <div className="flex shrink-0 items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDetailTarget({
                                            kind: 'step',
                                            item: st,
                                            parentTask: task,
                                          })
                                        }
                                        className={`rounded-md px-2 py-0.5 text-[12px] font-semibold tabular-nums ${
                                          st.quote_price != null
                                            ? st.price_paid
                                              ? 'bg-[#34C759]/15 text-[#248A3D]'
                                              : 'bg-[#F2F2F7] text-[#1C1C1E]'
                                            : 'text-[#007AFF]'
                                        }`}
                                      >
                                        {st.quote_price != null
                                          ? formatMoney(
                                              st.quote_price,
                                              st.quote_currency || project.default_currency
                                            )
                                          : '+$'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setDetailTarget({
                                            kind: 'step',
                                            item: st,
                                            parentTask: task,
                                          })
                                        }
                                        aria-label="Step side note"
                                        className="flex h-7 w-7 items-center justify-center rounded-full text-[#007AFF]"
                                      >
                                        <Info className="h-4 w-4" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}

                              <div className="flex items-center gap-2 py-2 pl-5 pr-3">
                                <input
                                  value={stepDrafts[sec.id] || ''}
                                  onChange={(e) =>
                                    setStepDrafts((prev) => ({
                                      ...prev,
                                      [sec.id]: e.target.value,
                                    }))
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddStep(sec.id, task.location_id);
                                    }
                                  }}
                                  placeholder="+ Add step..."
                                  className="h-9 flex-1 rounded-lg bg-[#F2F2F7] px-3 text-[16px] outline-none placeholder:text-[#8E8E93]"
                                />
                                <button
                                  type="button"
                                  onClick={() => handleAddStep(sec.id, task.location_id)}
                                  className="h-9 rounded-lg bg-[#007AFF] px-3 text-[13px] font-semibold text-white"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}

                    <div className="px-3 py-2">
                      {addingSectionTaskId === task.id ? (
                        <div className="flex gap-2">
                          <input
                            value={newSectionTitle}
                            onChange={(e) => setNewSectionTitle(e.target.value)}
                            placeholder={`Section ${taskSections.length + 1}: ...`}
                            className="h-9 flex-1 rounded-lg bg-white px-3 text-[16px] outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => handleAddSection(task.id)}
                            className="h-9 rounded-lg bg-[#007AFF] px-3 text-[13px] font-semibold text-white"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setAddingSectionTaskId(null)}
                            className="h-9 rounded-lg bg-white px-2.5 text-[13px] text-[#8E8E93]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setAddingSectionTaskId(task.id);
                            setNewSectionTitle(`Section ${taskSections.length + 1}: `);
                          }}
                          className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#007AFF]"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Add Section</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => openAddTaskForLocation(loc ? loc.id : '')}
            className="flex h-10 w-full items-center gap-1.5 px-3 text-[13.5px] font-semibold text-[#007AFF] active:bg-[#F2F2F7]"
          >
            <Plus className="h-4 w-4" />
            <span>Add line at {loc ? loc.name : 'General'}</span>
          </button>
        </div>
      </section>
    );
  };

  return (
    <div className="space-y-3.5">
      {/* Top Running Total + Quick Receipts Access */}
      <div className="flex items-center justify-between gap-2 rounded-2xl bg-white px-3.5 py-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Top Total · {doneTaskCount}/{tasks.length} Done
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-[20px] font-bold tabular-nums text-[#1C1C1E]">
              {formatMoney(totals.combined, project.default_currency)}
            </span>
            <span className="text-[12px] font-medium tabular-nums text-[#8E8E93]">
              Paid {formatMoney(totals.paid, project.default_currency)}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowQuickReceipts(true)}
            className="flex h-9 items-center gap-1 rounded-full bg-[#F2F2F7] px-3 text-[12.5px] font-semibold text-[#007AFF] active:opacity-75"
          >
            <Receipt className="h-3.5 w-3.5" />
            <span>Receipts ({receiptFiles.length})</span>
          </button>
          <button
            type="button"
            onClick={openNewLocationModal}
            className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3 text-[12.5px] font-semibold text-white active:opacity-80"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Stop</span>
          </button>
        </div>
      </div>

      {/* Pick Location First — Horizontal Stop Selector */}
      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        <button
          type="button"
          onClick={() => setSelectedLocId('all')}
          className={`h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold transition ${
            selectedLocId === 'all'
              ? 'bg-[#1C1C1E] text-white'
              : 'bg-white text-[#3C3C43] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
          }`}
        >
          All Stops ({orderedLocations.length})
        </button>

        {orderedLocations.map((loc, idx) => (
          <button
            key={loc.id}
            type="button"
            onClick={() => setSelectedLocId(loc.id)}
            className={`h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold transition ${
              selectedLocId === loc.id
                ? 'bg-[#007AFF] text-white'
                : 'bg-white text-[#3C3C43] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
            }`}
          >
            {idx + 1}. {loc.name}
            {loc.city ? ` · ${loc.city}` : ''}
          </button>
        ))}

        {generalTasks.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedLocId('general')}
            className={`h-8 shrink-0 rounded-full px-3 text-[12.5px] font-semibold transition ${
              selectedLocId === 'general'
                ? 'bg-[#1C1C1E] text-white'
                : 'bg-white text-[#3C3C43] shadow-[0_1px_2px_rgba(0,0,0,0.05)]'
            }`}
          >
            General ({generalTasks.length})
          </button>
        )}
      </div>

      {/* Location-Grouped Compact Sections */}
      <div className="space-y-4">
        {visibleLocations.map((loc) => {
          const stopIdx = orderedLocations.findIndex((l) => l.id === loc.id) + 1;
          const locTasks = tasks
            .filter((t) => t.location_id === loc.id)
            .sort((a, b) => a.sort_order - b.sort_order);
          return renderTaskGroup(loc.id, loc, stopIdx, locTasks);
        })}

        {showGeneralGroup && renderTaskGroup('general', null, null, generalTasks)}
      </div>

      {/* Bottom Grand Total Card */}
      <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <div className="flex items-center justify-between">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Bottom Total ({project.default_currency})
            </div>
            <div className="text-[22px] font-bold tabular-nums text-[#1C1C1E]">
              {formatMoney(totals.combined, project.default_currency)}
            </div>
            <div className="text-[12px] tabular-nums text-[#8E8E93]">
              ≈ {formatMoney(altTotal, altCurrency)} (₱{project.exchange_rate_php}/$1)
            </div>
          </div>
          <div className="text-right text-[12.5px] tabular-nums">
            <div className="font-semibold text-[#248A3D]">
              Paid: {formatMoney(totals.paid, project.default_currency)}
            </div>
            <div className="font-semibold text-[#FF9500]">
              Quoted: {formatMoney(totals.quoted, project.default_currency)}
            </div>
          </div>
        </div>
      </div>

      {/* Side Note & Line Detail Sheet */}
      {detailTarget && (
        <ItemDetailSheet
          project={project}
          target={detailTarget}
          locations={orderedLocations}
          files={files}
          currentUser={currentUser}
          onClose={() => setDetailTarget(null)}
          onRefresh={onRefresh}
        />
      )}

      {/* Add / Edit Location Stop Sheet */}
      {locModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-3.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setLocModalOpen(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">
                {editingLoc ? 'Edit Location Stop' : 'New Location Stop'}
              </h2>
              <button
                type="button"
                disabled={!lName.trim()}
                onClick={handleSaveLocation}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>

            <form onSubmit={handleSaveLocation} className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-white">
                <input
                  required
                  value={lName}
                  onChange={(e) => setLName(e.target.value)}
                  placeholder="Office / Building (e.g. LTO District, Notary)"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                  <input
                    value={lCity}
                    onChange={(e) => setLCity(e.target.value)}
                    placeholder="City (e.g. Vigan, Manila)"
                    className="col-span-2 h-11 px-4 text-[16px] outline-none"
                  />
                  <input
                    type="number"
                    value={lSort}
                    onChange={(e) => setLSort(e.target.value)}
                    placeholder="Stop #"
                    className="h-11 px-3 text-[16px] outline-none"
                  />
                </div>
                <input
                  value={lAddress}
                  onChange={(e) => setLAddress(e.target.value)}
                  placeholder="Street / Address"
                  className="h-11 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={lHours}
                  onChange={(e) => setLHours(e.target.value)}
                  placeholder="Hours (e.g. 8:00 AM - 5:00 PM)"
                  className="h-11 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  type="tel"
                  value={lPhone}
                  onChange={(e) => setLPhone(e.target.value)}
                  placeholder="Office phone"
                  className="h-11 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={lMapsUrl}
                  onChange={(e) => setLMapsUrl(e.target.value)}
                  placeholder="Google Maps / Website link"
                  className="h-11 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <textarea
                  rows={2}
                  value={lNotes}
                  onChange={(e) => setLNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full px-4 py-2.5 text-[16px] outline-none"
                />
              </div>

              <div className="rounded-2xl bg-white p-3.5">
                <div className="mb-2 text-[12px] font-semibold uppercase text-[#8E8E93]">
                  Days Open
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const active = lDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() =>
                          setLDays((prev) =>
                            prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                          )
                        }
                        className={`h-9 rounded-lg px-3 text-[13px] font-semibold ${
                          active ? 'bg-[#34C759] text-white' : 'bg-[#F2F2F7] text-[#8E8E93]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>

              {editingLoc && (
                <button
                  type="button"
                  onClick={handleDeleteLocation}
                  className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-white text-[15px] font-semibold text-[#FF3B30]"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Delete Location Stop</span>
                </button>
              )}
            </form>
          </div>
        </div>
      )}

      {/* Quick Add Line Modal */}
      {addTaskOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-3.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setAddTaskOpen(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">Add Requirement</h2>
              <button
                type="button"
                disabled={!tTitle.trim()}
                onClick={handleCreateTask}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Add
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-white">
                <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-1">
                  <span className="text-[13px] text-[#8E8E93]">Location</span>
                  <select
                    value={tLocationId}
                    onChange={(e) => setTLocationId(e.target.value)}
                    className="h-10 max-w-[68%] bg-white text-right text-[15px] font-medium text-[#007AFF] outline-none"
                  >
                    <option value="">General</option>
                    {orderedLocations.map((loc, idx) => (
                      <option key={loc.id} value={loc.id}>
                        {idx + 1}. {loc.name}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  required
                  value={tTitle}
                  onChange={(e) => setTTitle(e.target.value)}
                  placeholder="Requirement (e.g. Notarize Affidavit)"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                  <select
                    value={tCurrency}
                    onChange={(e) => setTCurrency(e.target.value as Currency)}
                    className="h-11 bg-white px-3 text-[16px] outline-none"
                  >
                    <option value="PHP">PHP</option>
                    <option value="USD">USD</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={tPrice}
                    onChange={(e) => setTPrice(e.target.value)}
                    placeholder="Quote price"
                    className="col-span-2 h-11 px-4 text-[16px] outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                  <input
                    value={tPerson}
                    onChange={(e) => setTPerson(e.target.value)}
                    placeholder="Person"
                    className="h-11 px-4 text-[16px] outline-none"
                  />
                  <input
                    type="tel"
                    value={tPhone}
                    onChange={(e) => setTPhone(e.target.value)}
                    placeholder="Phone"
                    className="h-11 px-4 text-[16px] outline-none"
                  />
                </div>
                <textarea
                  rows={2}
                  value={tNotes}
                  onChange={(e) => setTNotes(e.target.value)}
                  placeholder="Side note"
                  className="w-full px-4 py-2.5 text-[16px] outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
                <button
                  type="button"
                  onClick={() => setTCategory('permit')}
                  className={`h-8 rounded-[8px] ${
                    tCategory === 'permit'
                      ? 'bg-white text-[#C93400] shadow-sm'
                      : 'text-[#8E8E93]'
                  }`}
                >
                  Permit / Filing
                </button>
                <button
                  type="button"
                  onClick={() => setTCategory('task')}
                  className={`h-8 rounded-[8px] ${
                    tCategory === 'task' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                  }`}
                >
                  To-Do Task
                </button>
              </div>

              <label className="flex items-center justify-between rounded-2xl bg-white px-4 py-3 text-[14px] font-medium">
                <span>Include Section 1, 2 &amp; 3</span>
                <input
                  type="checkbox"
                  checked={tDefaultSections}
                  onChange={(e) => setTDefaultSections(e.target.checked)}
                  className="h-5 w-5 accent-[#007AFF]"
                />
              </label>
            </form>
          </div>
        </div>
      )}

      {/* Quick Receipts & Quotes Drawer (from Top Pill) */}
      {showQuickReceipts && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-3.5 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setShowQuickReceipts(false);
                  onOpenReceiptsTab();
                }}
                className="text-[14px] font-semibold text-[#007AFF]"
              >
                All Files →
              </button>
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">Receipts &amp; Quotes</h2>
              <button
                type="button"
                onClick={() => setShowQuickReceipts(false)}
                className="text-[16px] font-semibold text-[#007AFF]"
              >
                Done
              </button>
            </div>

            <label className="mb-3 flex h-11 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#007AFF] text-[14px] font-semibold text-white active:opacity-80">
              <Camera className="h-4 w-4" />
              <span>{quickUploading ? 'Uploading Receipt...' : 'Snap / Upload Receipt'}</span>
              <input
                type="file"
                accept="image/*,.pdf"
                disabled={quickUploading}
                onChange={handleQuickSnapReceipt}
                className="hidden"
              />
            </label>

            <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white">
              {receiptFiles.length === 0 && (
                <div className="p-4 text-center text-[13px] text-[#8E8E93]">
                  No receipts or quotes uploaded yet.
                </div>
              )}
              {receiptFiles.map((f) => (
                <div key={f.id} className="flex items-center justify-between gap-2.5 p-3">
                  <div className="flex min-w-0 items-center gap-2.5">
                    {f.file_type === 'photo' && quickUrls[f.id] ? (
                      <img
                        src={quickUrls[f.id]}
                        alt={f.file_name}
                        className="h-10 w-10 shrink-0 rounded-lg object-cover"
                      />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#007AFF]/10 text-[#007AFF]">
                        <FileText className="h-4 w-4" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="truncate text-[13.5px] font-semibold text-[#1C1C1E]">
                        {f.notes || f.file_name}
                      </div>
                      <div className="text-[11px] text-[#8E8E93]">
                        {f.doc_tag} · {f.uploaded_by} · {formatShortDate(f.created_at)}
                      </div>
                    </div>
                  </div>
                  {quickUrls[f.id] && (
                    <a
                      href={quickUrls[f.id]}
                      target="_blank"
                      rel="noreferrer"
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#F2F2F7] text-[#007AFF]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
