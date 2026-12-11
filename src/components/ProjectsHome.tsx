import { useState } from 'react';
import {
  ChevronRight,
  Download,
  FolderKanban,
  LogOut,
  Plus,
  Settings,
  UserPlus,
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
import { callOpsApi } from '../lib/opsApi';
import { computeCombinedTotals } from '../lib/finance';
import { downloadMasterExcel } from '../lib/excelExport';
import InstallAppBanner from './InstallAppBanner';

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

const COLORS = ['#007AFF', '#0F766E', '#5856D6', '#FF9500', '#FF3B30', '#1C1C1E'];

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
  const [color, setColor] = useState('#007AFF');
  const [saving, setSaving] = useState(false);

  const [displayNameDraft, setDisplayNameDraft] = useState(currentUser.display_name);
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberName, setNewMemberName] = useState('');
  const [menuMsg, setMenuMsg] = useState<string | null>(null);

  const openTaskCount = tasks.filter((t) => !t.is_completed).length;
  const activePermitCount = tasks.filter((t) => t.category === 'permit' && !t.is_completed).length;
  const totalPhp = projects.reduce((sum, p) => {
    const t = computeCombinedTotals(
      p,
      tasks.filter((x) => x.project_id === p.id),
      steps.filter((x) => x.project_id === p.id),
      costs.filter((x) => x.project_id === p.id)
    );
    return sum + (p.default_currency === 'PHP' ? t.combined : 0);
  }, 0);
  const totalUsd = projects.reduce((sum, p) => {
    const t = computeCombinedTotals(
      p,
      tasks.filter((x) => x.project_id === p.id),
      steps.filter((x) => x.project_id === p.id),
      costs.filter((x) => x.project_id === p.id)
    );
    return sum + (p.default_currency === 'USD' ? t.combined : 0);
  }, 0);

  const handleCreateProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    const slugBase = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    const slug = `${slugBase || 'project'}-${Date.now().toString().slice(-4)}`;
    try {
      await callOpsApi('create_project', {
        slug,
        name: name.trim(),
        subtitle: subtitle.trim(),
        country_region: region.trim(),
        accent_color: color,
        default_currency: currency,
        sort_order: projects.length + 1,
      });
      setName('');
      setSubtitle('');
      setShowNewProject(false);
      await onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSaveProfile = async () => {
    if (!displayNameDraft.trim()) return;
    await callOpsApi('update_display_name', {
      display_name: displayNameDraft.trim(),
    });
    setMenuMsg('Display name updated.');
    await onRefresh();
  };

  const handleAddTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberEmail.trim()) return;
    try {
      await callOpsApi('add_team_member', {
        email: newMemberEmail.trim().toLowerCase(),
        display_name: newMemberName.trim() || newMemberEmail.trim().split('@')[0],
      });
      setNewMemberEmail('');
      setNewMemberName('');
      setMenuMsg('Team email added. They can now sign up / sign in.');
      await onRefresh();
    } catch (err) {
      setMenuMsg(err instanceof Error ? err.message : 'Unable to add member');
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
    <div className="min-h-screen bg-[#F2F2F7] pb-12 safe-top safe-bottom">
      <header className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/85 px-4 pb-3 pt-3 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-end justify-between">
          <div>
            <div className="text-[12px] font-medium text-[#8E8E93]">
              366 Industries · {currentUser.display_name}
            </div>
            <h1 className="text-[28px] font-bold leading-tight tracking-tight text-[#1C1C1E]">
              Projects
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowNewProject(true)}
              aria-label="New Project"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-[#007AFF] text-white shadow-sm active:opacity-80"
            >
              <Plus className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setShowMenu(true)}
              aria-label="Settings"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-[#1C1C1E] shadow-sm active:opacity-70"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl space-y-4 px-4 pt-4">
        <InstallAppBanner />

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <div className="text-[11px] font-medium text-[#8E8E93]">Open Tasks</div>
            <div className="mt-0.5 text-[22px] font-bold tabular-nums text-[#1C1C1E]">
              {openTaskCount}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <div className="text-[11px] font-medium text-[#8E8E93]">Permits</div>
            <div className="mt-0.5 text-[22px] font-bold tabular-nums text-[#FF9500]">
              {activePermitCount}
            </div>
          </div>
          <div className="rounded-2xl bg-white p-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.05)]">
            <div className="text-[11px] font-medium text-[#8E8E93]">Costs</div>
            <div className="mt-0.5 truncate text-[13px] font-bold tabular-nums text-[#1C1C1E]">
              {formatMoney(totalPhp, 'PHP')}
            </div>
            <div className="truncate text-[12px] font-semibold tabular-nums text-[#8E8E93]">
              {formatMoney(totalUsd, 'USD')}
            </div>
          </div>
        </div>

        <div>
          <div className="mb-2 px-1 text-[12px] font-semibold uppercase tracking-wide text-[#8E8E93]">
            Active Businesses
          </div>
          <div className="space-y-2.5">
            {projects.map((project) => {
              const pTasks = tasks.filter((t) => t.project_id === project.id);
              const doneCount = pTasks.filter((t) => t.is_completed).length;
              const totalCount = pTasks.length;
              const pct = totalCount ? Math.round((doneCount / totalCount) * 100) : 0;
              const pCosts = costs.filter((c) => c.project_id === project.id);
              const pSteps = steps.filter((s) => s.project_id === project.id);
              const pTotal = computeCombinedTotals(project, pTasks, pSteps, pCosts).combined;

              return (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => onSelectProject(project.id)}
                  className="flex w-full items-center gap-3.5 rounded-2xl bg-white p-4 text-left shadow-[0_1px_3px_rgba(0,0,0,0.06)] transition active:scale-[0.985]"
                >
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-white shadow-sm"
                    style={{ backgroundColor: project.accent_color }}
                  >
                    <FolderKanban className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[16px] font-semibold text-[#1C1C1E]">
                      {project.name}
                    </div>
                    <div className="mt-0.5 truncate text-[13px] text-[#8E8E93]">
                      {project.country_region}
                      {project.subtitle ? ` · ${project.subtitle}` : ''}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2.5">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#E5E5EA]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: project.accent_color,
                          }}
                        />
                      </div>
                      <span className="text-[12px] font-medium tabular-nums text-[#8E8E93]">
                        {doneCount}/{totalCount}
                      </span>
                      <span className="text-[12px] font-semibold tabular-nums text-[#1C1C1E]">
                        {formatMoney(pTotal, project.default_currency)}
                      </span>
                    </div>
                  </div>
                  <ChevronRight className="h-5 w-5 shrink-0 text-[#C7C7CC]" />
                </button>
              );
            })}
          </div>
        </div>
      </main>

      {showNewProject && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setShowNewProject(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">New Project</h2>
              <button
                type="button"
                disabled={saving || !name.trim()}
                onClick={handleCreateProject}
                className="text-[16px] font-semibold text-[#007AFF] disabled:opacity-40"
              >
                {saving ? 'Saving' : 'Add'}
              </button>
            </div>
            <form onSubmit={handleCreateProject} className="space-y-3">
              <div className="overflow-hidden rounded-2xl bg-white">
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Project Name"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  placeholder="Short Description"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <div className="grid grid-cols-2 divide-x divide-black/[0.06]">
                  <input
                    value={region}
                    onChange={(e) => setRegion(e.target.value)}
                    placeholder="Region"
                    className="h-12 w-full px-4 text-[16px] outline-none"
                  />
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="h-12 w-full bg-white px-4 text-[16px] outline-none"
                  >
                    <option value="PHP">PHP (₱)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                </div>
              </div>

              <div className="rounded-2xl bg-white p-4">
                <div className="mb-2.5 text-[13px] font-medium text-[#8E8E93]">Badge Color</div>
                <div className="flex justify-between">
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`h-9 w-9 rounded-full transition ${
                        color === c ? 'ring-2 ring-[#1C1C1E] ring-offset-2' : ''
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {showMenu && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="max-h-[88vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <span className="w-12" />
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">Team &amp; Settings</h2>
              <button
                type="button"
                onClick={() => {
                  setShowMenu(false);
                  setMenuMsg(null);
                }}
                className="text-[16px] font-semibold text-[#007AFF]"
              >
                Done
              </button>
            </div>

            {menuMsg && (
              <div className="mb-3 rounded-xl bg-[#34C759]/15 px-3.5 py-2.5 text-[13px] font-medium text-[#248A3D]">
                {menuMsg}
              </div>
            )}

            <div className="space-y-4">
              <div className="rounded-2xl bg-white p-4">
                <div className="mb-2 text-[12px] font-semibold uppercase text-[#8E8E93]">
                  Your Stamp Name
                </div>
                <div className="flex gap-2">
                  <input
                    value={displayNameDraft}
                    onChange={(e) => setDisplayNameDraft(e.target.value)}
                    className="h-11 flex-1 rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleSaveProfile}
                    className="h-11 rounded-xl bg-[#007AFF] px-4 text-[14px] font-semibold text-white"
                  >
                    Save
                  </button>
                </div>
              </div>

              {currentUser.role === 'admin' && (
                <div className="rounded-2xl bg-white p-4">
                  <div className="mb-2.5 flex items-center gap-1.5 text-[12px] font-semibold uppercase text-[#8E8E93]">
                    <UserPlus className="h-4 w-4 text-[#007AFF]" />
                    <span>Authorized Team Members</span>
                  </div>
                  <div className="mb-3 divide-y divide-black/[0.06] rounded-xl bg-[#F2F2F7]">
                    {teamMembers.map((m) => (
                      <div
                        key={m.email}
                        className="flex items-center justify-between px-3 py-2.5 text-[13px]"
                      >
                        <div className="min-w-0 truncate">
                          <span className="font-semibold text-[#1C1C1E]">{m.display_name}</span>
                          <span className="ml-1.5 text-[#8E8E93]">{m.email}</span>
                        </div>
                        <span className="ml-2 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold uppercase text-[#8E8E93]">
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
                      className="h-11 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                    />
                    <div className="flex gap-2">
                      <input
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        placeholder="Display name"
                        className="h-11 flex-1 rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                      />
                      <button
                        type="submit"
                        className="h-11 rounded-xl bg-[#007AFF] px-4 text-[14px] font-semibold text-white"
                      >
                        Allow
                      </button>
                    </div>
                  </form>
                </div>
              )}

              <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white">
                <button
                  type="button"
                  onClick={handleExport}
                  className="flex h-12 w-full items-center justify-between px-4 text-[15px] font-medium text-[#007AFF] active:bg-[#F2F2F7]"
                >
                  <span>Download Excel Backup (.xlsx)</span>
                  <Download className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => supabase.auth.signOut()}
                  className="flex h-12 w-full items-center justify-between px-4 text-[15px] font-medium text-[#FF3B30] active:bg-[#F2F2F7]"
                >
                  <span>Sign Out</span>
                  <LogOut className="h-4 w-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
