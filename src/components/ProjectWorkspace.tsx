import { useState } from 'react';
import {
  Calculator as CalcIcon,
  Calendar as CalendarIcon,
  ChevronLeft,
  MapPinned,
  PenTool,
  Receipt,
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
import { callOpsApi } from '../lib/opsApi';
import { normalizeDateKey } from '../lib/calendar';
import RoadmapTab from './tabs/RoadmapTab';
import CalendarTab from './tabs/CalendarTab';
import CostsTab from './tabs/CostsTab';
import FilesTab from './tabs/FilesTab';
import BoardTab from './tabs/BoardTab';

type TabKey = 'roadmap' | 'calendar' | 'costs' | 'receipts' | 'board';

interface ProjectWorkspaceProps {
  project: OpsProject;
  allProjects: OpsProject[];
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
  allProjects,
  tasks,
  sections,
  steps,
  locations,
  costs,
  files,
  whiteboard,
  currentUser,
  onBack,
  onRefresh,
}: ProjectWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<TabKey>('roadmap');
  const [editingHeader, setEditingHeader] = useState(false);
  const [name, setName] = useState(project.name);
  const [subtitle, setSubtitle] = useState(project.subtitle);
  const [region, setRegion] = useState(project.country_region);
  const [currency, setCurrency] = useState<Currency>(project.default_currency);
  const [rate, setRate] = useState(String(project.exchange_rate_php || 58));
  const [targetDate, setTargetDate] = useState(normalizeDateKey(project.target_date));

  const handleSaveHeader = async (e: React.FormEvent) => {
    e.preventDefault();
    await callOpsApi('update_project', {
      id: project.id,
      name: name.trim() || project.name,
      subtitle: subtitle.trim(),
      country_region: region.trim(),
      default_currency: currency,
      exchange_rate_php: Number(rate) || 58,
      target_date: targetDate || null,
    });
    setEditingHeader(false);
    await onRefresh();
  };

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'roadmap', label: 'Roadmap', icon: <MapPinned className="h-[22px] w-[22px]" /> },
    { key: 'calendar', label: 'Calendar', icon: <CalendarIcon className="h-[22px] w-[22px]" /> },
    { key: 'costs', label: 'Costs', icon: <CalcIcon className="h-[22px] w-[22px]" /> },
    { key: 'receipts', label: 'Receipts', icon: <Receipt className="h-[22px] w-[22px]" /> },
    { key: 'board', label: 'Board', icon: <PenTool className="h-[22px] w-[22px]" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F2F2F7] pb-24 safe-top">
      <header className="sticky top-0 z-20 border-b border-black/[0.08] bg-[#F2F2F7]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center justify-between gap-2 px-2 py-2.5">
          <button
            type="button"
            onClick={onBack}
            className="flex h-9 items-center gap-0.5 rounded-lg px-1.5 text-[16px] font-medium text-[#007AFF] active:opacity-60"
          >
            <ChevronLeft className="h-6 w-6 -ml-1" />
            <span>Projects</span>
          </button>

          <div className="min-w-0 flex-1 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: project.accent_color }}
              />
              <h1 className="truncate text-[16px] font-semibold text-[#1C1C1E]">
                {project.name}
              </h1>
            </div>
            <p className="truncate text-[11px] text-[#8E8E93]">{project.country_region}</p>
          </div>

          <button
            type="button"
            onClick={() => setEditingHeader(true)}
            className="flex h-9 items-center rounded-lg px-2 text-[16px] font-medium text-[#007AFF] active:opacity-60"
          >
            Edit
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-lg px-3.5 pt-3">
        {activeTab === 'roadmap' && (
          <RoadmapTab
            project={project}
            locations={locations}
            tasks={tasks}
            sections={sections}
            steps={steps}
            costs={costs}
            files={files}
            currentUser={currentUser}
            onOpenReceiptsTab={() => setActiveTab('receipts')}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'calendar' && (
          <CalendarTab
            project={project}
            locations={locations}
            tasks={tasks}
            sections={sections}
            steps={steps}
            files={files}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'costs' && (
          <CostsTab
            project={project}
            allProjects={allProjects}
            tasks={tasks}
            sections={sections}
            steps={steps}
            costs={costs}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'receipts' && (
          <FilesTab
            project={project}
            locations={locations}
            files={files}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
        {activeTab === 'board' && (
          <BoardTab
            project={project}
            locations={locations}
            tasks={tasks}
            sections={sections}
            steps={steps}
            files={files}
            whiteboard={whiteboard}
            currentUser={currentUser}
            onRefresh={onRefresh}
          />
        )}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 z-30 border-t border-black/[0.08] bg-white/88 backdrop-blur-2xl safe-bottom">
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {tabs.map((t) => {
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10.5px] font-semibold transition ${
                  active ? 'text-[#007AFF]' : 'text-[#8E8E93]'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {editingHeader && (
        <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/40 sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-[24px] bg-[#F2F2F7] p-5 sm:rounded-[24px] safe-bottom">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden" />
            <div className="mb-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setEditingHeader(false)}
                className="text-[16px] text-[#007AFF]"
              >
                Cancel
              </button>
              <h2 className="text-[17px] font-semibold text-[#1C1C1E]">Edit Project</h2>
              <button
                type="button"
                onClick={handleSaveHeader}
                className="text-[16px] font-semibold text-[#007AFF]"
              >
                Save
              </button>
            </div>
            <form onSubmit={handleSaveHeader} className="space-y-3">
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
                  placeholder="Subtitle"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <input
                  value={region}
                  onChange={(e) => setRegion(e.target.value)}
                  placeholder="Region"
                  className="h-12 w-full border-b border-black/[0.06] px-4 text-[16px] outline-none"
                />
                <div className="grid grid-cols-2 divide-x divide-black/[0.06]">
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as Currency)}
                    className="h-12 w-full bg-white px-4 text-[16px] outline-none"
                  >
                    <option value="PHP">PHP (₱)</option>
                    <option value="USD">USD ($)</option>
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    value={rate}
                    onChange={(e) => setRate(e.target.value)}
                    placeholder="PHP / $1"
                    className="h-12 w-full px-4 text-[16px] outline-none"
                  />
                </div>
                <label className="flex items-center justify-between border-t border-black/[0.06] px-4 py-2.5">
                  <span className="text-[14px] text-[#8E8E93]">Target / Launch Date</span>
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(e) => setTargetDate(e.target.value)}
                    className="bg-transparent text-[16px] outline-none"
                  />
                </label>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
