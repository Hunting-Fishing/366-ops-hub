import { useState } from 'react';
import {
  Check,
  ExternalLink,
  Mail,
  MapPin,
  Phone,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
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
      <div className="grid grid-cols-3 gap-1 rounded-2xl bg-slate-200/70 p-1 text-xs font-semibold">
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
            className={`h-9 rounded-xl transition ${
              segment === key ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {segment === 'permits' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowPermitModal(true)}
              className="flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white"
              style={{ backgroundColor: project.accent_color }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Permit</span>
            </button>
          </div>
          {permits.map((p) => (
            <div key={p.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => handleTogglePermit(p)}
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 ${
                    p.is_completed
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-white'
                  }`}
                >
                  {p.is_completed && <Check className="h-4 w-4 stroke-[3]" />}
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900">{p.title}</div>
                  {p.agency && <div className="text-xs text-slate-500">Agency: {p.agency}</div>}
                  {p.fee_estimate != null && (
                    <div className="mt-0.5 text-xs font-semibold text-slate-700">
                      Est. Fee: {formatMoney(p.fee_estimate, p.fee_currency)}
                    </div>
                  )}
                  {p.notes && <p className="mt-1 text-xs text-slate-600">{p.notes}</p>}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <select
                      value={p.status}
                      onChange={(e) => handlePermitStatusChange(p, e.target.value as TaskStatus)}
                      className="h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-semibold text-slate-700"
                    >
                      {PERMIT_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                    {p.is_completed && p.completed_at && (
                      <span className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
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
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowContactModal(true)}
              className="flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white"
              style={{ backgroundColor: project.accent_color }}
            >
              <Plus className="h-4 w-4" />
              <span>Add Person</span>
            </button>
          </div>
          {contacts.map((c) => (
            <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-slate-900">{c.name}</div>
                  {c.role_org && <div className="text-xs font-medium text-slate-500">{c.role_org}</div>}
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm('Remove this contact?')) return;
                    await supabase.from('contacts').delete().eq('id', c.id);
                    await onRefresh();
                  }}
                  className="p-1 text-slate-400 hover:text-red-600"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              {c.notes && <p className="mt-1.5 text-xs text-slate-600">{c.notes}</p>}
              <div className="mt-2.5 flex flex-wrap gap-2">
                {c.phone && (
                  <a
                    href={`tel:${c.phone}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-50 px-3 text-xs font-semibold text-teal-800"
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>{c.phone}</span>
                  </a>
                )}
                {c.email && (
                  <a
                    href={`mailto:${c.email}`}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-100 px-3 text-xs font-semibold text-slate-700"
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
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowLocationModal(true)}
              className="flex h-9 items-center gap-1 rounded-full px-3.5 text-xs font-semibold text-white"
              style={{ backgroundColor: project.accent_color }}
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
                className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-slate-900">{loc.name}</div>
                    {loc.address && (
                      <div className="mt-0.5 flex items-start gap-1 text-xs text-slate-500">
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
                    className="p-1 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-1">
                  {WEEK_DAYS.map((day) => {
                    const open = (loc.open_days || []).includes(day);
                    return (
                      <span
                        key={day}
                        className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                          open
                            ? 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200'
                            : 'bg-slate-100 text-slate-400'
                        }`}
                      >
                        {day}
                      </span>
                    );
                  })}
                </div>

                {loc.open_hours && (
                  <div className="mt-1.5 text-xs font-semibold text-slate-700">
                    Hours: {loc.open_hours}
                  </div>
                )}
                {loc.notes && <p className="mt-1 text-xs text-slate-600">{loc.notes}</p>}

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {href && (
                    <a
                      href={href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Open Link / Map</span>
                    </a>
                  )}
                  {loc.phone && (
                    <a
                      href={`tel:${loc.phone}`}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-teal-50 px-3 text-xs font-semibold text-teal-800"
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
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">New Permit / Accreditation</h2>
              <button type="button" onClick={() => setShowPermitModal(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreatePermit} className="space-y-3">
              <input
                required
                value={pTitle}
                onChange={(e) => setPTitle(e.target.value)}
                placeholder="Permit name (e.g. DENR ECC / CNC)"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                value={pAgency}
                onChange={(e) => setPAgency(e.target.value)}
                placeholder="Agency (e.g. NWRB, LTO, DTI)"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={pCurrency}
                  onChange={(e) => setPCurrency(e.target.value as Currency)}
                  className="h-11 rounded-xl border border-slate-200 bg-white px-2 text-sm"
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
                  className="col-span-2 h-11 rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <textarea
                rows={2}
                value={pNotes}
                onChange={(e) => setPNotes(e.target.value)}
                placeholder="Requirements / notes..."
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Save Permit
              </button>
            </form>
          </div>
        </div>
      )}

      {showContactModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Add Person (Who to Talk To)</h2>
              <button type="button" onClick={() => setShowContactModal(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateContact} className="space-y-3">
              <input
                required
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                placeholder="Name"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                value={cRole}
                onChange={(e) => setCRole(e.target.value)}
                placeholder="Role / Agency / Company"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                type="tel"
                value={cPhone}
                onChange={(e) => setCPhone(e.target.value)}
                placeholder="Phone number"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                type="email"
                value={cEmail}
                onChange={(e) => setCEmail(e.target.value)}
                placeholder="Email"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <textarea
                rows={2}
                value={cNotes}
                onChange={(e) => setCNotes(e.target.value)}
                placeholder="Notes (what they handle, best time to call)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Save Contact
              </button>
            </form>
          </div>
        </div>
      )}

      {showLocationModal && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold">Add Place & Open Days</h2>
              <button type="button" onClick={() => setShowLocationModal(false)}>
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>
            <form onSubmit={handleCreateLocation} className="space-y-3">
              <input
                required
                value={lName}
                onChange={(e) => setLName(e.target.value)}
                placeholder="Office / Site Name"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                value={lAddress}
                onChange={(e) => setLAddress(e.target.value)}
                placeholder="Address"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Days Open (tap to toggle)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {WEEK_DAYS.map((day) => {
                    const active = lDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleDay(day)}
                        className={`h-9 rounded-lg px-3 text-xs font-semibold transition ${
                          active
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-500'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                value={lHours}
                onChange={(e) => setLHours(e.target.value)}
                placeholder="Hours (e.g. 8:00 AM - 5:00 PM)"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                type="tel"
                value={lPhone}
                onChange={(e) => setLPhone(e.target.value)}
                placeholder="Office phone"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <input
                value={lMapsUrl}
                onChange={(e) => setLMapsUrl(e.target.value)}
                placeholder="Google Maps / Website link (optional)"
                className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
              />
              <textarea
                rows={2}
                value={lNotes}
                onChange={(e) => setLNotes(e.target.value)}
                placeholder="Notes (window number, cut-off times...)"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Save Place
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
