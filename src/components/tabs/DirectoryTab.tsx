import { useState } from 'react';
import { Check, ExternalLink, Mail, MapPin, Phone, Plus, Trash2 } from 'lucide-react';
import type {
  Currency,
  OpsContact,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTeamMember,
  TaskStatus,
} from '../../lib/types';
import { formatMoney, formatShortDate, supabase } from '../../lib/supabase';

interface DirectoryTabProps {
  project: OpsProject;
  permits: OpsTask[];
  contacts: OpsContact[];
  locations: OpsLocation[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

type Segment = 'permits' | 'people' | 'places';
const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PERMIT_STATUSES: { value: TaskStatus; label: string }[] = [
  { value: 'open', label: 'Open' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'done', label: 'Done' },
];

export default function DirectoryTab({
  project,
  permits,
  contacts,
  locations,
  currentUser,
  onRefresh,
}: DirectoryTabProps) {
  const [segment, setSegment] = useState<Segment>('permits');

  const [showPermitModal, setShowPermitModal] = useState(false);
  const [pTitle, setPTitle] = useState('');
  const [pAgency, setPAgency] = useState('');
  const [pFee, setPFee] = useState('');
  const [pCurrency, setPCurrency] = useState<Currency>(project.default_currency);
  const [pNotes, setPNotes] = useState('');

  const [showContactModal, setShowContactModal] = useState(false);
  const [cName, setCName] = useState('');
  const [cRole, setCRole] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cEmail, setCEmail] = useState('');
  const [cNotes, setCNotes] = useState('');

  const [showLocationModal, setShowLocationModal] = useState(false);
  const [lName, setLName] = useState('');
  const [lAddress, setLAddress] = useState('');
  const [lMapsUrl, setLMapsUrl] = useState('');
  const [lDays, setLDays] = useState<string[]>(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const [lHours, setLHours] = useState('8:00 AM - 5:00 PM');
  const [lPhone, setLPhone] = useState('');
  const [lNotes, setLNotes] = useState('');

  const handleTogglePermit = async (permit: OpsTask) => {
    const nextDone = !permit.is_completed;
    await supabase
      .from('tasks')
      .update({
        is_completed: nextDone,
        status: nextDone ? 'approved' : 'open',
        completed_by: nextDone ? currentUser.display_name : null,
        completed_at: nextDone ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', permit.id);
    await onRefresh();
  };

  const handlePermitStatusChange = async (permit: OpsTask, status: TaskStatus) => {
    const done = status === 'approved' || status === 'done';
    await supabase
      .from('tasks')
      .update({
        status,
        is_completed: done,
        completed_by: done ? permit.completed_by || currentUser.display_name : null,
        completed_at: done ? permit.completed_at || new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', permit.id);
    await onRefresh();
  };

  const handleCreatePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pTitle.trim()) return;
    await supabase.from('tasks').insert({
      project_id: project.id,
      title: pTitle.trim(),
      category: 'permit',
      agency: pAgency.trim(),
      fee_estimate: pFee ? Number(pFee) : null,
      fee_currency: pCurrency,
      notes: pNotes.trim(),
    });
    setPTitle('');
    setPAgency('');
    setPFee('');
    setPNotes('');
    setShowPermitModal(false);
    await onRefresh();
  };

  const handleCreateContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cName.trim()) return;
    await supabase.from('contacts').insert({
      project_id: project.id,
      name: cName.trim(),
      role_org: cRole.trim(),
      phone: cPhone.trim(),
      email: cEmail.trim(),
      notes: cNotes.trim(),
    });
    setCName('');
    setCRole('');
    setCPhone('');
    setCEmail('');
    setCNotes('');
    setShowContactModal(false);
    await onRefresh();
  };

  const handleCreateLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lName.trim()) return;
    await supabase.from('locations').insert({
      project_id: project.id,
      name: lName.trim(),
      address: lAddress.trim(),
      maps_url: lMapsUrl.trim(),
      open_days: lDays,
      open_hours: lHours.trim(),
      phone: lPhone.trim(),
      notes: lNotes.trim(),
    });
    setLName('');
    setLAddress('');
    setLMapsUrl('');
    setLDays(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    setLHours('8:00 AM - 5:00 PM');
    setLPhone('');
    setLNotes('');
    setShowLocationModal(false);
    await onRefresh();
  };

  const toggleDay = (day: string) => {
    setLDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const getMapHref = (loc: OpsLocation) => {
    if (loc.maps_url) return loc.maps_url;
    if (!loc.address) return null;
    if (/^https?:\/\//i.test(loc.address)) return loc.address;
    return `https://maps.google.com/?q=${encodeURIComponent(loc.address)}`;
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[13px] font-semibold">
        {(
          [
            ['permits', `Permits (${permits.length})`],
            ['people', `People (${contacts.length})`],
            ['places', `Places (${locations.length})`],
          ] as [Segment, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSegment(key)}
            className={`h-8 rounded-[8px] transition ${
              segment === key ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {segment === 'permits' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowPermitModal(true)}
              className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
            >
              <Plus className="h-4 w-4" />
              <span>Add Permit</span>
            </button>
          </div>
          {permits.map((p) => (
            <div
              key={p.id}
              className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleTogglePermit(p)}
                  className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                    p.is_completed
                      ? 'border-[#34C759] bg-[#34C759] text-white'
                      : 'border-[#C7C7CC] bg-white'
                  }`}
                >
                  {p.is_completed && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold text-[#1C1C1E]">{p.title}</div>
                  {p.agency && <div className="text-[13px] text-[#8E8E93]">Agency: {p.agency}</div>}
                  {p.fee_estimate != null && (
                    <div className="mt-0.5 text-[13px] font-semibold tabular-nums text-[#1C1C1E]">
                      Est. Fee: {formatMoney(p.fee_estimate, p.fee_currency)}
                    </div>
                  )}
                  {p.notes && <p className="mt-1 text-[13px] text-[#3C3C43]">{p.notes}</p>}
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={p.status}
                      onChange={(e) => handlePermitStatusChange(p, e.target.value as TaskStatus)}
                      className="h-8 rounded-lg bg-[#F2F2F7] px-2.5 text-[13px] font-semibold text-[#1C1C1E] outline-none"
                    >
                      {PERMIT_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    {p.is_completed && p.completed_at && (
                      <span className="rounded-full bg-[#34C759]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#248A3D]">
                        ✓ {p.completed_by || 'Team'} · {formatShortDate(p.completed_at)}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {segment === 'people' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
            >
              <Plus className="h-4 w-4" />
              <span>Add Person</span>
            </button>
          </div>
          {contacts.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[16px] font-semibold text-[#1C1C1E]">{c.name}</div>
                  {c.role_org && <div className="text-[13px] text-[#8E8E93]">{c.role_org}</div>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Remove this contact?')) return;
                    await supabase.from('contacts').delete().eq('id', c.id);
                    await onRefresh();
                  }}
                  className="p-1 text-[#C7C7CC] hover:text-[#FF3B30]"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {c.notes && <p className="mt-1.5 text-[13px] text-[#3C3C43]">{c.notes}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {c.phone && (
                  <a
                    href={`tel:${c.phone}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#34C759]/15 px-3.5 text-[13px] font-semibold text-[#248A3D]"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{c.phone}</span>
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#007AFF]/12 px-3.5 text-[13px] font-semibold text-[#007AFF]"
                  >
                    <Mail className="h-3.5 w-3.5" />
                    <span>{c.email}</span>
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {segment === 'places' && (
        <div className="space-y-2.5">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowLocationModal(true)}
              className="flex h-9 items-center gap-1 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white active:opacity-80"
            >
              <Plus className="h-4 w-4" />
              <span>Add Place</span>
            </button>
          </div>
          {locations.map((loc) => {
            const href = getMapHref(loc);
            return (
              <div
                key={loc.id}
                className="rounded-2xl bg-white p-4 shadow-[0_1px_3px_rgba(0,0,0,0.06)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[16px] font-semibold text-[#1C1C1E]">{loc.name}</div>
                    {loc.address && (
                      <div className="mt-0.5 flex items-start gap-1 text-[13px] text-[#8E8E93]">
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{loc.address}</span>
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm('Remove this location?')) return;
                      await supabase.from('locations').delete().eq('id', loc.id);
                      await onRefresh();
                    }}
                    className="p-1 text-[#C7C7CC] hover:text-[#FF3B30]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const open = (loc.open_days || []).includes(day);
                    return (
                      <span
                        key={day}
                        className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                          open
                            ? 'bg-[#34C759]/15 text-[#248A3D]'
                            : 'bg-[#F2F2F7] text-[#C7C7CC]'
                        }`}
                      >
                        {day}
                      </span>
                    );
                  })}
                </div>

                {loc.open_hours && (
                  <div className="mt-2 text-[13px] font-semibold text-[#1C1C1E]">
                    Hours: {loc.open_hours}
                  </div>
                )}
                {loc.notes && <p className="mt-1 text-[13px] text-[#3C3C43]">{loc.notes}</p>}

                <div className="mt-3 flex flex-wrap gap-2">
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#007AFF] px-3.5 text-[13px] font-semibold text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Maps / Portal</span>
                    </a>
                  )}
                  {loc.phone && (
                    <a
                      href={`tel:${loc.phone}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#34C759]/15 px-3.5 text-[13px] font-semibold text-[#248A3D]"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>{loc.phone}</span>
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showPermitModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowPermitModal(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">New Permit</h2>
              <button
                type="button"
                disabled={!pTitle.trim()}
                onClick={handleCreatePermit}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleCreatePermit} className="overflow-hidden rounded-2xl bg-white">
              <input
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="Permit name (e.g. DENR ECC / CNC)"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <input
                value={pAgency}
                onChange={(e) => setPAgency(e.target.value)}
                placeholder="Agency (e.g. NWRB, LTO, DTI)"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <div className="grid grid-cols-3 divide-x divide-black/[0.06] border-b border-black/[0.06]">
                <select
                  value={pCurrency}
                  onChange={(e) => setPCurrency(e.target.value as Currency)}
                  className="h-12 bg-white px-3 text-[16px] outline-none"
                >
                  <option value="PHP">PHP</option>
                  <option value="USD">USD</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  value={pFee}
                  onChange={(e) => setPFee(e.target.value)}
                  placeholder="Est. fee"
                  className="col-span-2 h-12 px-4 text-[16px] outline-none"
                />
              </div>
              <textarea
                rows={3}
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Requirements / notes"
                className="w-full px-4 py-3 text-[16px] outline-none"
              />
            </form>
          </div>
        </div>
      )}

      {showContactModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowContactModal(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">Add Person</h2>
              <button
                type="button"
                disabled={!cName.trim()}
                onClick={handleCreateContact}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleCreateContact} className="overflow-hidden rounded-2xl bg-white">
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Name"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <input
                value={cRole}
                onChange={(e) => setCRole(e.target.value)}
                placeholder="Role / Agency / Company"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="Phone number"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Email"
                className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
              />
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Notes"
                className="w-full px-4 py-3 text-[16px] outline-none"
              />
            </form>
          </div>
        </div>
      )}

      {showLocationModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowLocationModal(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">Add Place</h2>
              <button
                type="button"
                disabled={!lName.trim()}
                onClick={handleCreateLocation}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleCreateLocation} className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-white">
                <input
                  required
                  value={lName}
                  onChange={(e) => setLName(e.target.value)}
                  placeholder="Office / Site Name"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={lAddress}
                  onChange={(e) => setLAddress(e.target.value)}
                  placeholder="Address"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={lHours}
                  onChange={(e) => setLHours(e.target.value)}
                  placeholder="Hours (e.g. 8:00 AM - 5:00 PM)"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  type="tel"
                  value={lPhone}
                  onChange={(e) => setLPhone(e.target.value)}
                  placeholder="Office phone"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={lMapsUrl}
                  onChange={(e) => setLMapsUrl(e.target.value)}
                  placeholder="Google Maps / Website link"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <textarea
                  rows={2}
                  value={lNotes}
                  onChange={(e) => setLNotes(e.target.value)}
                  placeholder="Notes"
                  className="w-full px-4 py-3 text-[16px] outline-none"
                />
              </div>

              <div className="rounded-2xl bg-white p-4">
                <div className="mb-2 text-[13px] font-semibold text-[#8E8E93]">
                  Days Open (tap to toggle)
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const active = lDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`h-9 rounded-lg px-3 text-[13px] font-semibold transition ${
                          active ? 'bg-[#34C759] text-white' : 'bg-[#F2F2F7] text-[#8E8E93]'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
