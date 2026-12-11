import { useState } from 'react';
import {
  ArrowLeft,
  Calculator as CalcIcon,
  CheckSquare,
  Edit3,
  FolderOpen,
  MapPin,
  PenTool,
  X,
} from 'lucide-react';
import type {
  Currency,
  OpsContact,
  OpsCost,
  OpsFile,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
  OpsTeamMember,
  OpsWhiteboard,
} from '../lib/types';
import { supabase } from '../lib/supabase';
import TasksTab from './tabs/TasksTab';
import DirectoryTab from './tabs/DirectoryTab';
import CostsTab from './tabs/CostsTab';
import FilesTab from './tabs/FilesTab';
import BoardTab from './tabs/BoardTab';

type TabKey = 'tasks' | 'places' | 'costs' | 'files' | 'board';

interface ProjectWorkspaceProps {
  project: OpsProject;
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  contacts: OpsContact[];
  locations: OpsLocation[];
  costs: OpsCost[];
  files: OpsFile[];
  whiteboard: OpsWhiteboard | null;
  currentUser: OpsTeamMember;
  onBack: () => void;
  onRefresh: () => Promise<void>;
}

export default function ProjectWorkspace({
  project,
  tasks,
  sections,
  steps,
  contacts,
  locations,
  costs,
  files,
  whiteboard,
  currentUser,
  onBack,
  onRefresh,
}: ProjectWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('tasks');
  const [editingHeader, setEditingHeader] = useState(false);
  const [name, setName] = useState(project.name);
  const [subtitle, setSubtitle] = useState(project.subtitle);
  const [region, setRegion] = useState(project.country_region);
  const [currency, setCurrency] = useState<Currency>(project.default_currency);
  const [rate, setRate] = useState(String(project.exchange_rate_php || 58));

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    await supabase
      .from('projects')
      .update({
        name: name.trim() || project.name,
        subtitle: subtitle.trim(),
        country_region: region.trim(),
        default_currency: currency,
        exchange_rate_php: Number(rate) || 58,
        updated_at: new Date().toISOString(),
      })
      .eq('id', project.id);
    setEditingHeader(false);
    await onRefresh();
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'tasks', label: 'Tasks', icon: <CheckSquare className="h-5 w-5" /> },
    { key: 'places', label: 'Places', icon: <MapPin className="h-5 w-5" /> },
    { key: 'costs', label: 'Costs', icon: <CalcIcon className="h-5 w-5" /> },
    { key: 'files', label: 'Files', icon: <FolderOpen className="h-5 w-5" /> },
    { key: 'board', label: 'Board', icon: <PenTool className="h-5 w-5" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F5F7FA] pb-24 safe-top">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="h-2 w-full" style={{ backgroundColor: project.accent_color }} />
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-700 active:bg-slate-100"
            aria-label="Back to Projects"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-base font-bold text-slate-900">{project.name}</h1>
            <p className="truncate text-xs text-slate-500">
              {project.country_region}
              {project.subtitle ? ` · ${project.subtitle}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditingHeader(true)}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600"
            aria-label="Edit Project Header"
          >
            <Edit3 className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 pt-4">
        {activeTab === 'tasks' && (
          <TasksTab
            project={project}
            tasks={tasks}
            sections={sections}
            steps={steps}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'places' && (
          <DirectoryTab
            project={project}
            permits={tasks.filter((t) => t.category === 'permit')}
            contacts={contacts}
            locations={locations}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'costs' && (
          <CostsTab
            project={project}
            costs={costs}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'files' && (
          <FilesTab
            project={project}
            files={files}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'board' && (
          <BoardTab
            project={project}
            whiteboard={whiteboard}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-slate-200 bg-white/95 backdrop-blur safe-bottom">
        <div className="mx-auto grid max-w-2xl grid-cols-5">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition ${
                  active ? 'text-slate-900' : 'text-slate-400'
                }`}
              >
                <span style={active ? { color: project.accent_color } : undefined}>{t.icon}</span>
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {editingHeader && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-slate-900/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 sm:rounded-2xl safe-bottom">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">Edit Project Header</h2>
              <button
                type="button"
                onClick={() => setEditingHeader(false)}
                className="rounded-lg p-1.5 text-slate-500"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveHeader} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Subtitle</label>
                <input
                  value={subtitle}
                  onChange={(e) => setSubtitle(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-1">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    Currency
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="h-11 w-full rounded-xl border border-slate-200 bg-white px-2 text-sm"
                  >
                    <option value="PHP">PHP</option>
                    <option value="USD">USD</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    PHP per 1 USD
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">Region</label>
                <input
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                className="h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
              >
                Save Header
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
