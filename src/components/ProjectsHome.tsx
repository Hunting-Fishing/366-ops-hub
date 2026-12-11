import { useState } from 'react';
import {
  ChevronRight,
  Download,
  LogOut,
  Plus,
  Settings,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Currency,
  OpsContact,
  OpsCost,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
} from '../lib/types';
import { formatMoney, supabase } from '../lib/supabase';
import { downloadMasterExcel } from '../lib/excelExport';

interface ProjectsHomeProps {
  projects: OpsProject[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  contacts: OpsContact[];
  locations: OpsLocation[];
  costs: OpsCost[];
  teamMembers: OpsTeamMember[];
  currentUser: OpsTeamMember;
  onSelectProject: (projectId: string) => void;
  onRefresh: () => Promise<void>;
}

const COLORS = ['#2563EB', '#0F766E', '#7C3AED', '#D97706', '#DC2626', '#0F172A'];

export default function ProjectsHome({
  projects,
  tasks,
  sections,
  steps,
  contacts,
  locations,
  costs,
  teamMembers,
  currentUser,
  onSelectProject,
  onRefresh,
}: ProjectsHomeProps) {
  const [showMenu, setShowMenu] = useState(false);
  const [showNewProject, setShowNewProject] = useState(false);
  const [name, setName] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [region, setRegion] = useState('Philippines');
  const [currency, setCurrency] = useState<Currency>('PHP');
  const [color, setColor] = useState('#0F766E');
  const [saving, setSaving] = useState(false);

  const [displayNameDraft, setDisplayNameDraft] = useState(currentUser.display_name);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [menuMsg, setMenuMsg] = useState<string | null>(null);

  const openTaskCount = tasks.filter((t) => !t.is_completed).length;
  const activePermitCount = tasks.filter((t) => t.category === 'permit' && !t.is_completed).length;
  const totalPhp = costs
    .filter((c) => c.currency === 'PHP')
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);
  const totalUsd = costs
    .filter((c) => c.currency === 'USD')
    .reduce((sum, c) => sum + Number(c.amount || 0), 0);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const slugBase = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${slugBase || 'project'}-${Date.now().toString().slice(-4)}`;
    const { error } = await supabase.from('projects').insert({
      slug,
      name: name.trim(),
      subtitle: subtitle.trim(),
      country_region: region.trim(),
      accent_color: color,
      default_currency: currency,
      sort_order: projects.length + 1,
    });
    setSaving(false);
    if (!error) {
      setName('');
      setSubtitle('');
      setShowNewProject(false);
      await onRefresh();
    }
  };

  const handleSaveProfile = async () => {
    if (!displayNameDraft.trim()) return;
    await supabase
      .from('team_members')
      .update({ display_name: displayNameDraft.trim() })
      .eq('email', currentUser.email);
    setMenuMsg('Display name updated.');
    await onRefresh();
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;
    const { error } = await supabase.from('team_members').insert({
      email: newMemberEmail.trim().toLowerCase(),
      display_name: newMemberName.trim() || newMemberEmail.trim().split('@')[0],
      role: 'member',
    });
    if (error) {
      setMenuMsg(error.message);
    } else {
      setNewMemberEmail('');
      setNewMemberName('');
      setMenuMsg('Team email added. They can now sign up / sign in.');
      await onRefresh();
    }
  };

  const handleExport = () => {
    downloadMasterExcel({
      projects,
      tasks,
      sections,
      steps,
      contacts,
      locations,
      costs,
    });
    setShowMenu(false);
  };

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-12 safe-top safe-bottom">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center justify-between">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">366 Ops Hub</h1>
            <p className="text-xs text-slate-500">Signed in as {currentUser.display_name}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 active:bg-slate-100"
              title="Download Excel snapshot"
            >
              <Download className="h-4 w-4 text-teal-700" />
              <span>Excel</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMenu(true)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 active:bg-slate-100"
              aria-label="Team & Settings"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">Open Tasks</div>
            <div className="mt-0.5 text-xl font-bold text-slate-900">{openTaskCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">Open Permits</div>
            <div className="mt-0.5 text-xl font-bold text-amber-700">{activePermitCount}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">Logged Costs</div>
            <div className="mt-0.5 text-xs font-bold text-slate-900">
              {formatMoney(totalPhp, 'PHP')}
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              {formatMoney(totalUsd, 'USD')}
            </div>
          </div>
        </div>

        <div className="space-y-3">
          {projects.map((project) => {
            const pTasks = tasks.filter((t) => t.project_id === project.id);
            const doneCount = pTasks.filter((t) => t.is_completed).length;
            const totalCount = pTasks.length;
            const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
            const pCosts = costs.filter((c) => c.project_id === project.id);
            const pTotal = pCosts
              .filter((c) => c.currency === project.default_currency)
              .reduce((s, c) => s + Number(c.amount || 0), 0);

            return (
              <button
                key={project.id}
                type="button"
                onClick={() => onSelectProject(project.id)}
                className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-sm transition active:scale-[0.99]"
              >
                <div className="h-2 w-full" style={{ backgroundColor: project.accent_color }} />
                <div className="flex items-center justify-between gap-3 p-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-base font-bold text-slate-900">
                        {project.name}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {project.country_region}
                      {project.subtitle ? ` · ${project.subtitle}` : ''}
                    </p>
                    <div className="mt-3 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: project.accent_color,
                          }}
                        />
                      </div>
                      <span className="text-xs font-semibold text-slate-600">
                        {doneCount}/{totalCount} tasks
                      </span>
                    </div>
                    <div className="mt-2 flex items-center gap-3 text-xs text-slate-500">
                      <span>
                        Budget:{' '}
                        <strong className="text-slate-800">
                          {formatMoney(pTotal, project.default_currency)}
                        </strong>
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-slate-400" />
                </div>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowNewProject(true)}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-slate-300 bg-white text-sm font-semibold text-slate-700 active:bg-slate-50"
        >
          <Plus className="h-4 w-4" />
          <span>Add New Business / Project</span>
        </button>
      </main>

      {showNewProject && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 p-0 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">New Project</h2>
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Project Name
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Solar Microgrid PH"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  Short Description
                </label>
                <input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Permits, equipment & launch"
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">Region</label>
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="PHP">PHP (₱)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600">
                  Header Color
                </label>
                <div className="flex gap-2.5">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-8 w-8 rounded-full transition ${color === c ? 'ring-2 ring-slate-900 ring-offset-2' : ''}`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <button
                type="submit"
                disabled={saving}
                className="mt-2 h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? 'Creating...' : 'Create Project'}
              </button>
            </form>
          </div>
        </div>
      )}

      {showMenu && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="max-h-[85vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Team & Export</h2>
              <button
                type="button"
                onClick={() => { setShowMenu(false); setMenuMsg(null); }}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {menuMsg && (
              <div className="mb-3 rounded-xl bg-teal-50 px-3 py-2 text-xs font-medium text-teal-800">
                {menuMsg}
              </div>
            )}

            <div className="space-y-4">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="text-xs font-semibold text-slate-500">
                  Your Name (stamped on checkmarks)
                </div>
                <div className="mt-2 flex gap-2">
                  <input
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="h-10 rounded-xl bg-slate-900 px-4 text-xs font-semibold text-white"
                  >
                    Save
                  </button>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExport}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-teal-700 text-sm font-semibold text-white"
              >
                <Download className="h-4 w-4" />
                <span>Download Master Excel (.xlsx)</span>
              </button>

              {currentUser.role === 'admin' && (
                <div className="rounded-xl border border-slate-200 p-3.5">
                  <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <UserPlus className="h-4 w-4 text-teal-700" />
                    <span>Authorized Team Members</span>
                  </div>
                  <div className="mb-3 space-y-1.5">
                    {teamMembers.map((m) => (
                      <div
                        key={m.email}
                        className="flex items-center justify-between rounded-lg bg-slate-50 px-2.5 py-1.5 text-xs"
                      >
                        <div>
                          <span className="font-semibold text-slate-800">{m.display_name}</span>
                          <span className="ml-1.5 text-slate-500">{m.email}</span>
                        </div>
                        <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-slate-600">
                          {m.role}
                        </span>
                      </div>
                    ))}
                  </div>
                  <form onSubmit={handleAddTeamMember} className="space-y-2">
                    <input
                      type="email"
                      required
                      value={newMemberEmail}
                      onChange={(e) => setNewMemberEmail(e.target.value)}
                      placeholder="Partner / Staff email"
                      className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs"
                    />
                    <div className="flex gap-2">
                      <input
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Display name (e.g. Marco)"
                        className="h-10 flex-1 rounded-xl border border-slate-200 px-3 text-xs"
                      />
                      <button
                        type="submit"
                        className="h-10 rounded-xl bg-slate-900 px-3 text-xs font-semibold text-white"
                      >
                        Allow
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <button
                type="button"
                onClick={() => supabase.auth.signOut()}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 text-sm font-semibold text-red-700"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
