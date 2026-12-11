import { useState } from 'react';
import {
  Bell,
  Calendar,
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
  TaskCategory,
} from '../lib/types';
import { formatMoney, supabase } from '../lib/supabase';
import { callOpsApi } from '../lib/opsApi';
import { computeCombinedTotals } from '../lib/finance';
import { downloadMasterExcel } from '../lib/excelExport';
import {
  buildGoogleCalendarUrl,
  downloadIcsFile,
  formatCalendarDateBadge,
  normalizeDateKey,
  type CalendarEventInput,
} from '../lib/calendar';
import {
  formatReadableDate,
  MonthYearCalendarGrid,
  type CalendarDotItem,
} from './MobileCalendar';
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
  const nowD = new Date();
  const todayYmd = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, '0')}-${String(nowD.getDate()).padStart(2, '0')}`;

  const [showMenu, setShowMenu] = useState(false);
  const [showMasterCal, setShowMasterCal] = useState(false);
  const [calFilterProjId, setCalFilterProjId] = useState<string>('all');
  const [calSelectedDay, setCalSelectedDay] = useState<string>(todayYmd);
  const [calViewMode, setCalViewMode] = useState<'day' | 'upcoming'>('day');
  const [quickAddCalOpen, setQuickAddCalOpen] = useState(false);
  const [qaProjectId, setQaProjectId] = useState<string>('');
  const [qaMode, setQaMode] = useState<'new' | 'existing'>('new');
  const [qaExistingKey, setQaExistingKey] = useState<string>('');
  const [qaTitle, setQaTitle] = useState<string>('');
  const [qaCategory, setQaCategory] = useState<TaskCategory>('permit');
  const [qaTime, setQaTime] = useState<string>('');
  const [qaSaving, setQaSaving] = useState(false);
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

  const masterCalItems = (() => {
    const projMap = new Map(projects.map((p) => [p.id, p]));
    const locMap = new Map(locations.map((l) => [l.id, l]));
    const taskMap = new Map(tasks.map((t) => [t.id, t]));
    const secMap = new Map(sections.map((s) => [s.id, s]));
    const list: {
      uid: string;
      projectId: string;
      projectName: string;
      projectColor: string;
      date: string;
      time: string;
      title: string;
      kindLabel: string;
      isCompleted: boolean;
      calEvent: CalendarEventInput;
    }[] = [];

    for (const p of projects) {
      const ymd = normalizeDateKey(p.target_date);
      if (!ymd) continue;
      list.push({
        uid: `proj-${p.id}`,
        projectId: p.id,
        projectName: p.name,
        projectColor: p.accent_color,
        date: ymd,
        time: '',
        title: `${p.name} — Target Date`,
        kindLabel: 'Milestone',
        isCompleted: false,
        calEvent: {
          id: `proj-${p.id}`,
          title: `${p.name} Target Date`,
          date: ymd,
          projectName: p.name,
          location: p.country_region,
          categoryLabel: 'Project Milestone',
        },
      });
    }
    for (const t of tasks) {
      const ymd = normalizeDateKey(t.due_date);
      if (!ymd) continue;
      const p = projMap.get(t.project_id);
      if (!p) continue;
      const loc = t.location_id ? locMap.get(t.location_id) : undefined;
      list.push({
        uid: `task-${t.id}`,
        projectId: p.id,
        projectName: p.name,
        projectColor: p.accent_color,
        date: ymd,
        time: t.due_time || '',
        title: t.title,
        kindLabel: t.category === 'permit' ? 'Permit' : 'Task',
        isCompleted: t.is_completed,
        calEvent: {
          id: t.id,
          title: t.title,
          date: ymd,
          time: t.due_time || '',
          projectName: p.name,
          location: loc ? `${loc.name}${loc.city ? ` (${loc.city})` : ''}` : p.country_region,
          categoryLabel: t.category === 'permit' ? 'Permit' : 'Task',
          details: t.notes,
        },
      });
    }
    for (const st of steps) {
      const ymd = normalizeDateKey(st.due_date);
      if (!ymd) continue;
      const p = projMap.get(st.project_id);
      const sec = secMap.get(st.section_id);
      const parentTask = sec ? taskMap.get(sec.task_id) : undefined;
      if (!p) continue;
      const loc = (st.location_id && locMap.get(st.location_id)) ||
        (parentTask?.location_id && locMap.get(parentTask.location_id)) ||
        undefined;
      list.push({
        uid: `step-${st.id}`,
        projectId: p.id,
        projectName: p.name,
        projectColor: p.accent_color,
        date: ymd,
        time: st.due_time || '',
        title: st.title,
        kindLabel: parentTask ? parentTask.title : 'Step',
        isCompleted: st.is_completed,
        calEvent: {
          id: st.id,
          title: st.title,
          date: ymd,
          time: st.due_time || '',
          projectName: p.name,
          location: loc ? `${loc.name}${loc.city ? ` (${loc.city})` : ''}` : p.country_region,
          categoryLabel: parentTask ? `Step of ${parentTask.title}` : 'Step',
          details: st.notes,
        },
      });
    }
    list.sort((a, b) => `${a.date} ${a.time || '23:59'}`.localeCompare(`${b.date} ${b.time || '23:59'}`));
    return list;
  })();

  const upcomingMasterCount = masterCalItems.filter((i) => !i.isCompleted).length;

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
        <div className="mx-auto flex max-w-lg items-end justify-between">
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
              onClick={() => setShowMasterCal(true)}
              aria-label="Master Calendar"
              className="relative flex h-9 items-center gap-1 rounded-full bg-white px-3 text-[13px] font-semibold text-[#007AFF] shadow-sm active:opacity-70"
            >
              <Calendar className="h-4 w-4" />
              <span>Cal</span>
              {upcomingMasterCount > 0 && (
                <span className="rounded-full bg-[#FF9500] px-1.5 py-0.2 text-[10px] font-bold text-white">
                  {upcomingMasterCount}
                </span>
              )}
            </button>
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

      <main className="mx-auto max-w-lg space-y-4 px-4 pt-4">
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
                    {(() => {
                      const nextEv = masterCalItems.find(
                        (i) => i.projectId === project.id && !i.isCompleted
                      );
                      const nextBadge = nextEv
                        ? formatCalendarDateBadge(nextEv.date, nextEv.time)
                        : null;
                      if (!nextBadge) return null;
                      return (
                        <div className="mt-1 inline-flex items-center gap-1 rounded-md bg-[#007AFF]/10 px-1.5 py-0.5 text-[11px] font-semibold text-[#007AFF]">
                          <Calendar className="h-3 w-3" />
                          <span>
                            Next: {nextBadge.text} · {nextEv?.title}
                          </span>
                        </div>
                      );
                    })()}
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

      {/* Master All-Projects Pop-Up Calendar Modal */}
      {showMasterCal && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-[24px] bg-[#F2F2F7] p-4 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-2.5 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-3 flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  const evs = masterCalItems
                    .filter((i) => !i.isCompleted && (calFilterProjId === 'all' || i.projectId === calFilterProjId))
                    .map((i) => i.calEvent);
                  if (evs.length > 0) {
                    downloadIcsFile(evs, '366-all-projects-calendar.ics', '366 Ops Hub');
                  }
                }}
                disabled={upcomingMasterCount === 0}
                className="flex items-center gap-1 text-[13px] font-semibold text-[#248A3D] disabled:opacity-40"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>Sync All (.ics)</span>
              </button>
              <h2 className="text-[16px] font-semibold text-[#1C1C1E]">Calendar</h2>
              <button
                type="button"
                onClick={() => {
                  setQuickAddCalOpen(false);
                  setShowMasterCal(false);
                }}
                className="text-[16px] font-semibold text-[#007AFF]"
              >
                Done
              </button>
            </div>

            {/* Project Filter Strip */}
            <div className="mb-2.5 flex gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setCalFilterProjId('all')}
                className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                  calFilterProjId === 'all' ? 'bg-[#1C1C1E] text-white' : 'bg-white text-[#1C1C1E]'
                }`}
              >
                All ({masterCalItems.length})
              </button>
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setCalFilterProjId(p.id)}
                  className={`flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-semibold ${
                    calFilterProjId === p.id ? 'bg-[#007AFF] text-white' : 'bg-white text-[#1C1C1E]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{
                      backgroundColor: calFilterProjId === p.id ? '#FFFFFF' : p.accent_color,
                    }}
                  />
                  <span>{p.name}</span>
                </button>
              ))}
            </div>

            {(() => {
              const scopedItems = masterCalItems.filter(
                (i) => calFilterProjId === 'all' || i.projectId === calFilterProjId
              );
              const dots: CalendarDotItem[] = scopedItems.map((i) => ({
                id: i.uid,
                date: i.date,
                color: i.isCompleted ? '#34C759' : i.projectColor,
                title: i.title,
                isCompleted: i.isCompleted,
              }));
              const agendaItems =
                calViewMode === 'day'
                  ? scopedItems.filter((i) => i.date === calSelectedDay)
                  : scopedItems.filter((i) => !i.isCompleted || i.date >= todayYmd);
              const dayShort = formatCalendarDateBadge(calSelectedDay)?.text || calSelectedDay;
              const activeProjId =
                qaProjectId ||
                (calFilterProjId !== 'all' ? calFilterProjId : projects[0]?.id || '');
              const projTasksForQa = tasks.filter((t) => t.project_id === activeProjId);
              const projStepsForQa = steps.filter((s) => s.project_id === activeProjId);

              const handleQuickAddCalSave = async (e: React.FormEvent) => {
                e.preventDefault();
                if (!calSelectedDay || qaSaving || !activeProjId) return;
                setQaSaving(true);
                try {
                  if (qaMode === 'existing' && qaExistingKey) {
                    const [kind, id] = qaExistingKey.split(':');
                    if (kind === 'task') {
                      await callOpsApi('update_task', {
                        id,
                        due_date: calSelectedDay,
                        due_time: qaTime.trim(),
                      });
                    } else if (kind === 'step') {
                      await callOpsApi('update_step', {
                        id,
                        due_date: calSelectedDay,
                        due_time: qaTime.trim(),
                      });
                    }
                  } else if (qaMode === 'new' && qaTitle.trim()) {
                    const targetProj = projects.find((p) => p.id === activeProjId);
                    await callOpsApi('create_task', {
                      project_id: activeProjId,
                      title: qaTitle.trim(),
                      category: qaCategory,
                      fee_currency: targetProj?.default_currency || 'PHP',
                      due_date: calSelectedDay,
                      due_time: qaTime.trim(),
                      sort_order: projTasksForQa.length + 1,
                      create_default_sections: false,
                    });
                  }
                  setQaTitle('');
                  setQaTime('');
                  setQuickAddCalOpen(false);
                  setCalViewMode('day');
                  await onRefresh();
                } finally {
                  setQaSaving(false);
                }
              };

              return (
                <div className="space-y-3">
                  {/* True 30-31 Day Mobile Phone Calendar Grid */}
                  <MonthYearCalendarGrid
                    selectedDate={calSelectedDay}
                    onSelectDate={(ymd) => {
                      setCalSelectedDay(ymd);
                      setCalViewMode('day');
                    }}
                    events={dots}
                  />

                  {/* Day Filter + "+ Add to Day" Bar */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="grid flex-1 grid-cols-2 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setCalViewMode('day')}
                        className={`h-8 truncate rounded-[8px] px-2 ${
                          calViewMode === 'day'
                            ? 'bg-white text-[#1C1C1E] shadow-sm'
                            : 'text-[#8E8E93]'
                        }`}
                      >
                        {dayShort}
                      </button>
                      <button
                        type="button"
                        onClick={() => setCalViewMode('upcoming')}
                        className={`h-8 rounded-[8px] ${
                          calViewMode === 'upcoming'
                            ? 'bg-white text-[#1C1C1E] shadow-sm'
                            : 'text-[#8E8E93]'
                        }`}
                      >
                        All Upcoming ({scopedItems.length})
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        if (!qaProjectId) {
                          setQaProjectId(
                            calFilterProjId !== 'all' ? calFilterProjId : projects[0]?.id || ''
                          );
                        }
                        setQuickAddCalOpen((v) => !v);
                      }}
                      className="flex h-8 shrink-0 items-center gap-1 rounded-full bg-[#007AFF] px-3 text-[12px] font-semibold text-white shadow-sm active:opacity-80"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add to {dayShort}</span>
                    </button>
                  </div>

                  {/* Inline Quick-Add Form for Selected Day */}
                  {quickAddCalOpen && projects.length > 0 && (
                    <form
                      onSubmit={handleQuickAddCalSave}
                      className="space-y-2 rounded-2xl bg-white p-3.5 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[12px] font-bold text-[#1C1C1E]">
                          Schedule on {formatReadableDate(calSelectedDay)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setQuickAddCalOpen(false)}
                          className="text-[12px] font-medium text-[#8E8E93]"
                        >
                          Cancel
                        </button>
                      </div>

                      <select
                        value={activeProjId}
                        onChange={(e) => {
                          setQaProjectId(e.target.value);
                          setQaExistingKey('');
                        }}
                        className="h-10 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] font-medium outline-none"
                      >
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>

                      <div className="grid grid-cols-2 gap-0.5 rounded-[10px] bg-[#F2F2F7] p-0.5 text-[12px] font-semibold">
                        <button
                          type="button"
                          onClick={() => setQaMode('new')}
                          className={`h-7 rounded-[8px] ${
                            qaMode === 'new' ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#8E8E93]'
                          }`}
                        >
                          New Permit / Task
                        </button>
                        <button
                          type="button"
                          onClick={() => setQaMode('existing')}
                          className={`h-7 rounded-[8px] ${
                            qaMode === 'existing'
                              ? 'bg-white text-[#1C1C1E] shadow-sm'
                              : 'text-[#8E8E93]'
                          }`}
                        >
                          Link Existing Line
                        </button>
                      </div>

                      {qaMode === 'new' ? (
                        <div className="space-y-2">
                          <input
                            autoFocus
                            value={qaTitle}
                            onChange={(e) => setQaTitle(e.target.value)}
                            placeholder="Permit, appointment, or task..."
                            className="h-10 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                          />
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={qaCategory}
                              onChange={(e) => setQaCategory(e.target.value as TaskCategory)}
                              className="h-10 rounded-xl bg-[#F2F2F7] px-2.5 text-[16px] outline-none"
                            >
                              <option value="permit">Permit</option>
                              <option value="task">To-Do</option>
                            </select>
                            <input
                              type="time"
                              value={qaTime}
                              onChange={(e) => setQaTime(e.target.value)}
                              className="h-10 rounded-xl bg-[#F2F2F7] px-2.5 text-[16px] outline-none"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <select
                            value={qaExistingKey}
                            onChange={(e) => setQaExistingKey(e.target.value)}
                            className="h-10 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                          >
                            <option value="">Pick task or step...</option>
                            {projTasksForQa.map((t) => (
                              <option key={t.id} value={`task:${t.id}`}>
                                {t.category === 'permit' ? '[Permit]' : '[Task]'} {t.title}
                              </option>
                            ))}
                            {projStepsForQa.map((st) => (
                              <option key={st.id} value={`step:${st.id}`}>
                                [Step] {st.title}
                              </option>
                            ))}
                          </select>
                          <input
                            type="time"
                            value={qaTime}
                            onChange={(e) => setQaTime(e.target.value)}
                            className="h-10 w-full rounded-xl bg-[#F2F2F7] px-3 text-[16px] outline-none"
                          />
                        </div>
                      )}

                      <button
                        type="submit"
                        disabled={
                          qaSaving || (qaMode === 'new' ? !qaTitle.trim() : !qaExistingKey)
                        }
                        className="h-10 w-full rounded-xl bg-[#007AFF] text-[14px] font-semibold text-white disabled:opacity-40"
                      >
                        {qaSaving ? 'Saving...' : `Save to ${dayShort}`}
                      </button>
                    </form>
                  )}

                  {/* Selected Day / Upcoming Agenda Cards */}
                  <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white">
                    {agendaItems.length === 0 ? (
                      <div className="p-5 text-center">
                        <div className="text-[13.5px] text-[#8E8E93]">
                          {calViewMode === 'day'
                            ? `Nothing scheduled for ${formatReadableDate(calSelectedDay)}.`
                            : 'No scheduled dates yet.'}
                        </div>
                      </div>
                    ) : (
                      agendaItems.map((item) => {
                        const badge = formatCalendarDateBadge(
                          item.date,
                          item.time,
                          item.isCompleted
                        );
                        return (
                          <div key={item.uid} className="px-3.5 py-3">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-1.5">
                                <span
                                  className="h-2 w-2 rounded-full"
                                  style={{ backgroundColor: item.projectColor }}
                                />
                                <span className="text-[11px] font-semibold text-[#8E8E93]">
                                  {item.projectName} · {item.kindLabel}
                                </span>
                              </div>
                              {badge && (
                                <span className="rounded bg-[#007AFF]/10 px-1.5 py-0.5 text-[10.5px] font-bold text-[#007AFF]">
                                  {badge.text}
                                </span>
                              )}
                            </div>
                            <div
                              className={`mt-1 text-[14.5px] font-semibold ${
                                item.isCompleted ? 'text-[#8E8E93] line-through' : 'text-[#1C1C1E]'
                              }`}
                            >
                              {item.title}
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <a
                                href={buildGoogleCalendarUrl(item.calEvent)}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#007AFF]/12 px-2.5 text-[11.5px] font-semibold text-[#007AFF]"
                              >
                                <Calendar className="h-3 w-3" />
                                <span>+ Google Cal</span>
                              </a>
                              <button
                                type="button"
                                onClick={() =>
                                  downloadIcsFile(
                                    [item.calEvent],
                                    `${item.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`,
                                    item.projectName
                                  )
                                }
                                className="inline-flex h-7 items-center gap-1 rounded-lg bg-[#34C759]/12 px-2.5 text-[11.5px] font-semibold text-[#248A3D]"
                              >
                                <Bell className="h-3 w-3" />
                                <span>Phone Alert</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setShowMasterCal(false);
                                  onSelectProject(item.projectId);
                                }}
                                className="ml-auto text-[12px] font-semibold text-[#007AFF]"
                              >
                                Open →
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })()}
          </div>
        </div>
      )}
    </div>
  );
}
