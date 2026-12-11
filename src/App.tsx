import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { AlertTriangle, ExternalLink, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  isSchemaNotExposedError,
  SUPABASE_API_SETTINGS_URL,
  supabase,
} from './lib/supabase';
import type {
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
} from './lib/types';
import AuthGate from './components/AuthGate';
import ProjectsHome from './components/ProjectsHome';
import ProjectWorkspace from './components/ProjectWorkspace';

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
  const [schemaError, setSchemaError] = useState(false);
  const [unauthorizedEmail, setUnauthorizedEmail] = useState<string | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [projects, setProjects] = useState<OpsProject[]>([]);
  const [tasks, setTasks] = useState<OpsTask[]>([]);
  const [sections, setSections] = useState<OpsTaskSection[]>([]);
  const [steps, setSteps] = useState<OpsTaskStep[]>([]);
  const [contacts, setContacts] = useState<OpsContact[]>([]);
  const [locations, setLocations] = useState<OpsLocation[]>([]);
  const [costs, setCosts] = useState<OpsCost[]>([]);
  const [files, setFiles] = useState<OpsFile[]>([]);
  const [whiteboards, setWhiteboards] = useState<OpsWhiteboard[]>([]);
  const [teamMembers, setTeamMembers] = useState<OpsTeamMember[]>([]);

  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session ?? null);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setAuthReady(true);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    if (!session?.user?.email) return;
    setLoadingData(true);
    setSchemaError(false);
    setUnauthorizedEmail(null);
    setFetchError(null);

    const [
      membersRes,
      projectsRes,
      tasksRes,
      sectionsRes,
      stepsRes,
      contactsRes,
      locationsRes,
      costsRes,
      filesRes,
      boardsRes,
    ] = await Promise.all([
      supabase.from('team_members').select('*').order('created_at'),
      supabase.from('projects').select('*').order('sort_order'),
      supabase.from('tasks').select('*').order('sort_order'),
      supabase.from('task_sections').select('*').order('sort_order'),
      supabase.from('task_steps').select('*').order('sort_order'),
      supabase.from('contacts').select('*').order('created_at'),
      supabase.from('locations').select('*').order('created_at'),
      supabase.from('costs').select('*').order('created_at'),
      supabase.from('files').select('*').order('created_at', { ascending: false }),
      supabase.from('whiteboards').select('*'),
    ]);

    const firstErr =
      membersRes.error ||
      projectsRes.error ||
      tasksRes.error ||
      sectionsRes.error ||
      stepsRes.error ||
      contactsRes.error ||
      locationsRes.error ||
      costsRes.error ||
      filesRes.error ||
      boardsRes.error;

    if (firstErr) {
      if (isSchemaNotExposedError(firstErr)) {
        setSchemaError(true);
      } else {
        setFetchError(firstErr.message);
      }
      setLoadingData(false);
      return;
    }

    const members = (membersRes.data ?? []) as OpsTeamMember[];
    const userEmail = session.user.email.toLowerCase();
    const matched = members.find((m) => m.email.toLowerCase() === userEmail);

    if (!matched) {
      setUnauthorizedEmail(session.user.email);
      setLoadingData(false);
      return;
    }

    setTeamMembers(members);
    setProjects((projectsRes.data ?? []) as OpsProject[]);
    setTasks((tasksRes.data ?? []) as OpsTask[]);
    setSections((sectionsRes.data ?? []) as OpsTaskSection[]);
    setSteps((stepsRes.data ?? []) as OpsTaskStep[]);
    setContacts((contactsRes.data ?? []) as OpsContact[]);
    setLocations((locationsRes.data ?? []) as OpsLocation[]);
    setCosts((costsRes.data ?? []) as OpsCost[]);
    setFiles((filesRes.data ?? []) as OpsFile[]);
    setWhiteboards((boardsRes.data ?? []) as OpsWhiteboard[]);
    setLoadingData(false);
  }, [session?.user?.email]);

  useEffect(() => {
    if (session) {
      loadAll();
    }
  }, [session, loadAll]);

  if (!authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F2F2F7] text-[15px] text-[#8E8E93]">
        Loading 366 Ops...
      </div>
    );
  }

  if (!session) {
    return <AuthGate />;
  }

  if (schemaError) {
    return (
      <div className="min-h-screen bg-[#F2F2F7] px-4 py-10 safe-top">
        <div className="mx-auto max-w-md rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
          <div className="mb-3 flex items-center gap-2.5 text-[#FF9500]">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <h1 className="text-[17px] font-bold text-[#1C1C1E]">
              One-Time Supabase Schema Step
            </h1>
          </div>
          <p className="text-[14px] leading-relaxed text-[#3C3C43]">
            Your isolated <code className="rounded bg-[#F2F2F7] px-1.5 py-0.5 text-xs">ops_hub</code>{' '}
            database schema is ready. To let the app read it over the Data API without touching
            your 366 <code className="rounded bg-[#F2F2F7] px-1.5 py-0.5 text-xs">public</code>{' '}
            tables:
          </p>
          <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-[13px] text-[#3C3C43]">
            <li>Open Supabase Data API Settings using the button below.</li>
            <li>
              Under <strong>Exposed schemas</strong>, add{' '}
              <code className="rounded bg-[#F2F2F7] px-1 py-0.5 font-semibold">ops_hub</code> and
              click <strong>Save</strong>.
            </li>
            <li>Come back here and tap Retry.</li>
          </ol>
          <div className="mt-4 space-y-2">
            <a
              href={SUPABASE_API_SETTINGS_URL}
              target="_blank"
              rel="noreferrer"
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#007AFF] text-[15px] font-semibold text-white"
            >
              <span>Open Supabase Data API Settings</span>
              <ExternalLink className="h-4 w-4" />
            </a>
            <button
              type="button"
              onClick={loadAll}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#F2F2F7] text-[15px] font-semibold text-[#1C1C1E]"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Retry Connection</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (unauthorizedEmail) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-4 py-10 safe-top">
        <div className="mx-auto max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center gap-2 text-red-600">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="text-base font-bold text-slate-900">Team Access Required</h1>
          </div>
          <p className="text-sm text-slate-600">
            Signed in as <strong>{unauthorizedEmail}</strong>, which is not yet on the{' '}
            <code className="rounded bg-slate-100 px-1 text-xs">ops_hub.team_members</code>{' '}
            allowlist. Ask Jordy to add your email under Settings → Authorized Team Members.
          </p>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="mt-4 h-11 w-full rounded-xl bg-slate-900 text-sm font-semibold text-white"
          >
            Sign Out
          </button>
        </div>
      </div>
    );
  }

  const currentUser = teamMembers.find(
    (m) => m.email.toLowerCase() === session.user.email?.toLowerCase()
  );

  if (loadingData && projects.length === 0) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] text-sm text-slate-500">
        Syncing projects...
      </div>
    );
  }

  if (fetchError && projects.length === 0) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] px-4 py-10">
        <div className="mx-auto max-w-md rounded-2xl border border-red-200 bg-white p-5">
          <h1 className="text-base font-bold text-slate-900">Connection Issue</h1>
          <p className="mt-1 text-xs text-red-700">{fetchError}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-4 h-10 w-full rounded-xl bg-slate-900 text-xs font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] text-sm text-slate-500">
        Loading profile...
      </div>
    );
  }

  const activeProject = projects.find((p) => p.id === selectedProjectId) || null;

  if (activeProject) {
    return (
      <ProjectWorkspace
        project={activeProject}
        tasks={tasks.filter((t) => t.project_id === activeProject.id)}
        sections={sections.filter((s) => s.project_id === activeProject.id)}
        steps={steps.filter((st) => st.project_id === activeProject.id)}
        contacts={contacts.filter((c) => c.project_id === activeProject.id)}
        locations={locations.filter((l) => l.project_id === activeProject.id)}
        costs={costs.filter((c) => c.project_id === activeProject.id)}
        files={files.filter((f) => f.project_id === activeProject.id)}
        whiteboard={whiteboards.find((w) => w.project_id === activeProject.id) || null}
        currentUser={currentUser}
        onBack={() => setSelectedProjectId(null)}
        onRefresh={loadAll}
      />
    );
  }

  return (
    <ProjectsHome
      projects={projects}
      tasks={tasks}
      sections={sections}
      steps={steps}
      contacts={contacts}
      locations={locations}
      costs={costs}
      teamMembers={teamMembers}
      currentUser={currentUser}
      onSelectProject={setSelectedProjectId}
      onRefresh={loadAll}
    />
  );
}
