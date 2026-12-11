import { useEffect, useState } from 'react';
import {
  Bell,
  Calendar,
  Camera,
  ExternalLink,
  FileText,
  Mail,
  Phone,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Currency,
  DocTag,
  OpsFile,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskStep,
  OpsTeamMember,
  TaskCategory,
  TaskStatus,
} from '../lib/types';
import { formatShortDate, OPS_BUCKET, supabase, toInputDate } from '../lib/supabase';
import { callOpsApi } from '../lib/opsApi';
import { DatePickerPopup, formatReadableDate } from './MobileCalendar';
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  normalizeDateKey,
} from '../lib/calendar';

export type LineTarget =
  | { kind: 'task'; item: OpsTask }
  | { kind: 'step'; item: OpsTaskStep; parentTask: OpsTask };

interface ItemDetailSheetProps {
  project: OpsProject;
  target: LineTarget;
  locations: OpsLocation[];
  files: OpsFile[];
  currentUser: OpsTeamMember;
  onClose: () => void;
  onRefresh: () => Promise<void>;
}

const TASK_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'done', label: 'Done' },
];

export default function ItemDetailSheet({
  project,
  target,
  locations,
  files,
  currentUser,
  onClose,
  onRefresh,
}: ItemDetailSheetProps) {
  const isTask = target.kind === 'task';
  const taskItem = isTask ? target.item : null;
  const stepItem = !isTask ? target.item : null;

  const [title, setTitle] = useState(target.item.title);
  const [category, setCategory] = useState<TaskCategory>(taskItem?.category || 'task');
  const [status, setStatus] = useState<TaskStatus>(taskItem?.status || 'open');
  const [locationId, setLocationId] = useState<string>(
    target.item.location_id || (target.kind === 'step' ? target.parentTask.location_id || '' : '')
  );

  const [priceStr, setPriceStr] = useState(
    isTask
      ? taskItem?.fee_estimate != null
        ? String(taskItem.fee_estimate)
        : ''
      : stepItem?.quote_price != null
        ? String(stepItem.quote_price)
        : ''
  );
  const [currency, setCurrency] = useState<Currency>(
    isTask
      ? taskItem?.fee_currency || project.default_currency
      : stepItem?.quote_currency || project.default_currency
  );
  const [pricePaid, setPricePaid] = useState(Boolean(target.item.price_paid));

  const [contactName, setContactName] = useState(target.item.contact_name || '');
  const [contactPhone, setContactPhone] = useState(target.item.contact_phone || '');
  const [contactEmail, setContactEmail] = useState(target.item.contact_email || '');
  const [dueDate, setDueDate] = useState(normalizeDateKey(target.item.due_date));
  const [dueTime, setDueTime] = useState(target.item.due_time || '');
  const [notes, setNotes] = useState(target.item.notes || '');

  const [isCompleted, setIsCompleted] = useState(Boolean(target.item.is_completed));
  const [completedBy, setCompletedBy] = useState(
    target.item.completed_by || currentUser.display_name
  );
  const [completedDate, setCompletedDate] = useState(toInputDate(target.item.completed_at));

  const [docTag, setDocTag] = useState<DocTag>('receipt');
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});

  const lineFiles = files.filter((f) =>
    isTask ? f.task_id === target.item.id && !f.step_id : f.step_id === target.item.id
  );

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (lineFiles.length === 0) return;
      const urls: Record<string, string> = {};
      await Promise.all(
        lineFiles.map(async (f) => {
          const { data } = await supabase.storage
            .from(OPS_BUCKET)
            .createSignedUrl(f.storage_path, 3600);
          if (data?.signedUrl) urls[f.id] = data.signedUrl;
        })
      );
      if (active) setSignedUrls(urls);
    };
    load();
    return () => {
      active = false;
    };
  }, [files, target.item.id]);

  const handleSave = async () => {
    if (!title.trim()) return;
    setSaving(true);
    setError(null);
    const parsedPrice = priceStr.trim() === '' ? null : Number(priceStr);
    const completedAtIso = isCompleted
      ? new Date(`${completedDate}T12:00:00`).toISOString()
      : null;

    try {
      if (isTask) {
        await callOpsApi('update_task', {
          id: target.item.id,
          title: title.trim(),
          category,
          status: isCompleted && status === 'open' ? 'done' : status,
          location_id: locationId || null,
          fee_estimate: parsedPrice,
          fee_currency: currency,
          price_paid: pricePaid,
          contact_name: contactName.trim(),
          contact_phone: contactPhone.trim(),
          contact_email: contactEmail.trim(),
          due_date: dueDate || null,
          due_time: dueTime.trim(),
          notes: notes.trim(),
          is_completed: isCompleted,
          completed_by: isCompleted ? completedBy.trim() || currentUser.display_name : null,
          completed_at: completedAtIso,
        });
      } else {
        await callOpsApi('update_step', {
          id: target.item.id,
          title: title.trim(),
          location_id: locationId || null,
          quote_price: parsedPrice,
          quote_currency: currency,
          price_paid: pricePaid,
          contact_name: contactName.trim(),
          contact_phone: contactPhone.trim(),
          contact_email: contactEmail.trim(),
          due_date: dueDate || null,
          due_time: dueTime.trim(),
          notes: notes.trim(),
          is_completed: isCompleted,
          completed_by: isCompleted ? completedBy.trim() || currentUser.display_name : null,
          completed_at: completedAtIso,
        });
      }
      await onRefresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadReceipt = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'photo' | 'document'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${project.id}/${Date.now()}_${safeName}`;
    const { error: upErr } = await supabase.storage
      .from(OPS_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (upErr) {
      setError(upErr.message);
      setUploading(false);
      return;
    }

    try {
      await callOpsApi('create_file', {
        project_id: project.id,
        location_id: locationId || null,
        task_id: isTask ? target.item.id : target.parentTask.id,
        step_id: isTask ? null : target.item.id,
        doc_tag: docTag,
        file_name: file.name,
        storage_path: storagePath,
        file_type: kind,
        mime_type: file.type || '',
        size_bytes: file.size || 0,
        uploaded_by: currentUser.display_name,
        notes: `${title.trim()} (${docTag})`,
      });
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to attach file');
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete "${target.item.title}"?`)) return;
    await callOpsApi(isTask ? 'delete_task' : 'delete_step', { id: target.item.id });
    await onRefresh();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
        <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
        <div className="mb-3.5 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="text-[16px] text-[#007AFF]"
          >
            Cancel
          </button>
          <h2 className="text-[16px] font-semibold text-[#1C1C1E]">
            {isTask ? 'Line Details & Side Note' : 'Step Details & Side Note'}
          </h2>
          <button
            type="button"
            disabled={saving || !title.trim()}
            onClick={handleSave}
            className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
          >
            {saving ? 'Saving' : 'Save'}
          </button>
        </div>

        {error && (
          <div className="mb-3 rounded-xl bg-[#FF3B30]/10 px-3 py-2 text-[13px] text-[#D70015]">
            {error}
          </div>
        )}

        <div className="space-y-3.5">
          {/* Title & Location Stop */}
          <div className="overflow-hidden rounded-2xl bg-white">
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Requirement or step title"
              className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] font-medium outline-none"
            />
            <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-1">
              <span className="text-[13px] text-[#8E8E93]">Location Stop</span>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
                className="h-10 max-w-[65%] bg-white text-right text-[15px] font-medium text-[#007AFF] outline-none"
              >
                <option value="">General (Unassigned)</option>
                {locations.map((loc, idx) => (
                  <option key={loc.id} value={loc.id}>
                    {idx + 1}. {loc.name}
                    {loc.city ? ` (${loc.city})` : ''}
                  </option>
                ))}
              </select>
            </div>
            {isTask && (
              <div className="grid grid-cols-2 divide-x divide-black/[0.06]">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TaskCategory)}
                  className="h-11 bg-white px-4 text-[15px] outline-none"
                >
                  <option value="task">Task</option>
                  <option value="permit">Permit</option>
                </select>
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value as TaskStatus)}
                  className="h-11 bg-white px-4 text-[15px] outline-none"
                >
                  {TASK_STATUSES.map((s) => (
                    <option key={s.value} value={s.value}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Quote / Price */}
          <div>
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Quote / Price on This Line
            </div>
            <div className="overflow-hidden rounded-2xl bg-white">
              <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <select
                  value={currency}
                  onChange={(e) => setCurrency(e.target.value as Currency)}
                  className="h-12 bg-white px-3 text-[16px] font-medium outline-none"
                >
                  <option value="PHP">PHP (₱)</option>
                  <option value="USD">USD ($)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={priceStr}
                  onChange={(e) => setPriceStr(e.target.value)}
                  placeholder="Quote price (e.g. 5000)"
                  className="col-span-2 h-12 px-4 text-[16px] tabular-nums outline-none"
                />
              </div>
              <label className="flex items-center justify-between px-4 py-3 text-[15px]">
                <span>Mark Price as Paid</span>
                <input
                  type="checkbox"
                  checked={pricePaid}
                  onChange={(e) => setPricePaid(e.target.checked)}
                  className="h-5 w-5 accent-[#34C759]"
                />
              </label>
            </div>
          </div>

          {/* Calendar & Google / Phone Reminder */}
          <div>
            <div className="mb-1 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                Schedule &amp; Phone Calendar Alert
              </span>
              {dueDate && (
                <button
                  type="button"
                  onClick={() => {
                    setDueDate('');
                    setDueTime('');
                  }}
                  className="text-[12px] font-medium text-[#FF3B30]"
                >
                  Clear date
                </button>
              )}
            </div>
            <div className="overflow-hidden rounded-2xl bg-white">
              <button
                type="button"
                onClick={() => setDatePickerOpen(true)}
                className="flex w-full items-center justify-between border-b border-black/[0.06] px-4 py-3 text-left active:bg-[#F2F2F7]"
              >
                <div>
                  <div className="text-[11px] font-semibold uppercase text-[#8E8E93]">
                    Scheduled Date &amp; Time
                  </div>
                  <div
                    className={`mt-0.5 text-[15px] font-semibold ${
                      dueDate ? 'text-[#1C1C1E]' : 'text-[#8E8E93]'
                    }`}
                  >
                    {dueDate
                      ? `${formatReadableDate(dueDate)}${dueTime ? ` · ${dueTime}` : ' · All day'}`
                      : 'Tap to pick on calendar...'}
                  </div>
                </div>
                <span className="inline-flex h-8 items-center gap-1 rounded-full bg-[#007AFF]/12 px-3 text-[12px] font-semibold text-[#007AFF]">
                  <Calendar className="h-3.5 w-3.5" />
                  <span>{dueDate ? 'Change' : 'Pick Date'}</span>
                </span>
              </button>
              {dueDate ? (
                <div className="grid grid-cols-2 gap-2 p-2.5">
                  {(() => {
                    const selectedLoc = locations.find((l) => l.id === locationId);
                    const locText = selectedLoc
                      ? `${selectedLoc.name}${selectedLoc.city ? ` (${selectedLoc.city})` : ''}${selectedLoc.address ? ` - ${selectedLoc.address}` : ''}`
                      : project.country_region;
                    const calEvent = {
                      id: target.item.id,
                      title: title.trim() || target.item.title,
                      date: dueDate,
                      time: dueTime,
                      projectName: project.name,
                      location: locText,
                      categoryLabel: isTask
                        ? category === 'permit'
                          ? 'Permit / Filing'
                          : 'To-Do Task'
                        : `Step of ${target.parentTask.title}`,
                      details: [
                        contactName ? `Contact: ${contactName}${contactPhone ? ` (${contactPhone})` : ''}` : '',
                        notes.trim(),
                      ]
                        .filter(Boolean)
                        .join('\n'),
                    };
                    return (
                      <>
                        <a
                          href={buildGoogleCalendarUrl(calEvent)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] text-[13px] font-semibold text-white active:opacity-80"
                        >
                          <Calendar className="h-4 w-4" />
                          <span>Google Calendar</span>
                        </a>
                        <button
                          type="button"
                          onClick={() =>
                            downloadIcsFile(
                              [calEvent],
                              `${(title.trim() || 'ops-item').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                              project.name
                            )
                          }
                          className="flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[#34C759]/15 text-[13px] font-semibold text-[#248A3D] active:opacity-80"
                        >
                          <Bell className="h-4 w-4" />
                          <span>Phone Alert (.ics)</span>
                        </button>
                      </>
                    );
                  })()}
                </div>
              ) : (
                <div className="px-4 py-2.5 text-[12px] text-[#8E8E93]">
                  Pick a date above for 1-tap Google Calendar &amp; iPhone/Android alert sync.
                </div>
              )}
            </div>
          </div>

          {/* Person to Talk To */}
          <div>
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Person, Phone &amp; Email on This Line
            </div>
            <div className="overflow-hidden rounded-2xl bg-white">
              <input
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="Person to talk to (e.g. Engr. Santos)"
                className="h-11 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <div className="flex items-center border-b border-black/[0.06]">
                <input
                  type="tel"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Phone number"
                  className="h-11 flex-1 px-4 text-[16px] outline-none"
                />
                {contactPhone.trim() && (
                  <a
                    href={`tel:${contactPhone.trim()}`}
                    className="mr-2 inline-flex h-8 items-center gap-1 rounded-full bg-[#34C759]/15 px-3 text-[12px] font-semibold text-[#248A3D]"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Call</span>
                  </a>
                )}
              </div>
              <div className="flex items-center">
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="Email address"
                  className="h-11 flex-1 px-4 text-[16px] outline-none"
                />
                {contactEmail.trim() && (
                  <a
                    href={`mailto:${contactEmail.trim()}`}
                    className="mr-2 inline-flex h-8 items-center gap-1 rounded-full bg-[#007AFF]/12 px-3 text-[12px] font-semibold text-[#007AFF]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>Email</span>
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Side Note */}
          <div>
            <div className="mb-1 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
              Side Note / Instructions
            </div>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Window #, documents to bring, follow-up notes..."
              className="w-full rounded-2xl bg-white px-4 py-3 text-[16px] outline-none"
            />
          </div>

          {/* Receipt / Quote Upload on this line */}
          <div>
            <div className="mb-1 flex items-center justify-between px-1">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
                Receipts &amp; Quotes ({lineFiles.length})
              </span>
              <select
                value={docTag}
                onChange={(e) => setDocTag(e.target.value as DocTag)}
                className="rounded bg-transparent text-[12px] font-semibold text-[#007AFF] outline-none"
              >
                <option value="receipt">Tag: Receipt</option>
                <option value="quote">Tag: Quote</option>
                <option value="permit">Tag: Permit</option>
                <option value="photo">Tag: Photo</option>
              </select>
            </div>
            <div className="rounded-2xl bg-white p-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#007AFF] text-[13px] font-semibold text-white active:opacity-80">
                  <Camera className="h-4 w-4" />
                  <span>{uploading ? 'Uploading...' : 'Receipt Photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploading}
                    onChange={(e) => handleUploadReceipt(e, 'photo')}
                    className="hidden"
                  />
                </label>
                <label className="flex h-10 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#F2F2F7] text-[13px] font-semibold text-[#007AFF] active:opacity-80">
                  <Upload className="h-4 w-4" />
                  <span>{uploading ? 'Uploading...' : 'Quote / PDF'}</span>
                  <input
                    type="file"
                    accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
                    disabled={uploading}
                    onChange={(e) => handleUploadReceipt(e, 'document')}
                    className="hidden"
                  />
                </label>
              </div>

              {lineFiles.length > 0 && (
                <div className="mt-2.5 divide-y divide-black/[0.06]">
                  {lineFiles.map((f) => (
                    <div key={f.id} className="flex items-center justify-between gap-2 py-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <FileText className="h-4 w-4 shrink-0 text-[#007AFF]" />
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[#1C1C1E]">
                            {f.file_name}
                          </div>
                          <div className="text-[11px] text-[#8E8E93]">
                            {f.doc_tag} · {formatShortDate(f.created_at)}
                          </div>
                        </div>
                      </div>
                      {signedUrls[f.id] && (
                        <a
                          href={signedUrls[f.id]}
                          target="_blank"
                          rel="noreferrer"
                          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#F2F2F7] text-[#007AFF]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Completion stamp */}
          <div className="overflow-hidden rounded-2xl bg-white">
            <label className="flex items-center justify-between border-b border-black/[0.06] px-4 py-3 text-[15px]">
              <span>Completed</span>
              <input
                type="checkbox"
                checked={isCompleted}
                onChange={(e) => setIsCompleted(e.target.checked)}
                className="h-5 w-5 accent-[#34C759]"
              />
            </label>
            {isCompleted && (
              <div className="grid grid-cols-2 divide-x divide-black/[0.06]">
                <input
                  value={completedBy}
                  onChange={(e) => setCompletedBy(e.target.value)}
                  placeholder="Completed by"
                  className="h-11 px-4 text-[15px] outline-none"
                />
                <input
                  type="date"
                  value={completedDate}
                  onChange={(e) => setCompletedDate(e.target.value)}
                  className="h-11 px-3 text-[15px] outline-none"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDelete}
            className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl bg-white text-[15px] font-semibold text-[#FF3B30]"
          >
            <Trash2 className="h-4 w-4" />
            <span>Delete {isTask ? 'Line' : 'Step'}</span>
          </button>
        </div>
      </div>

      <DatePickerPopup
        open={datePickerOpen}
        title={title.trim() || target.item.title}
        subtitle={project.name}
        initialDate={dueDate}
        initialTime={dueTime}
        onClose={() => setDatePickerOpen(false)}
        onSave={(date, time) => {
          setDueDate(date);
          setDueTime(time);
          setDatePickerOpen(false);
        }}
      />
    </div>
  );
}
