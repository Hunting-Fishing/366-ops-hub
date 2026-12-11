import { useCallback, useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { ShieldAlert } from 'lucide-react';
import { supabase } from './lib/supabase';
import { callOpsApi, OpsApiError } from './lib/opsApi';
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

interface LoadAllResponse {
  team_members: OpsTeamMember[];
  projects: OpsProject[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  contacts: OpsContact[];
  locations: OpsLocation[];
  costs: OpsCost[];
  files: OpsFile[];
  whiteboards: OpsWhiteboard[];
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [loadingData, setLoadingData] = useState(false);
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
      if (
        data.session &&
        (window.location.search.includes('code=') ||
          window.location.hash.includes('access_token='))
      ) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession ?? null);
      setAuthReady(true);
      if (
        nextSession &&
        (window.location.search.includes('code=') ||
          window.location.hash.includes('access_token='))
      ) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const loadAll = useCallback(async () => {
    if (!session?.user?.email) return;
    setLoadingData(true);
    setUnauthorizedEmail(null);
    setFetchError(null);

    try {
      const data = await callOpsApi<LoadAllResponse>('load_all');
      const members = data.team_members ?? [];
      const userEmail = session.user.email.toLowerCase();
      const matched = members.find((m) => m.email.toLowerCase() === userEmail);

      if (!matched) {
        setUnauthorizedEmail(session.user.email);
        setLoadingData(false);
        return;
      }

      setTeamMembers(members);
      setProjects(data.projects ?? []);
      setTasks(data.tasks ?? []);
      setSections(data.sections ?? []);
      setSteps(data.steps ?? []);
      setContacts(data.contacts ?? []);
      setLocations(data.locations ?? []);
      setCosts(data.costs ?? []);
      setFiles(data.files ?? []);
      setWhiteboards(data.whiteboards ?? []);
    } catch (err) {
      if (err instanceof OpsApiError && err.code === 'not_authorized') {
        setUnauthorizedEmail(err.email || session.user.email);
      } else {
        setFetchError(err instanceof Error ? err.message : 'Unable to load workspace');
      }
    } finally {
      setLoadingData(false);
    }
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

  if (unauthorizedEmail) {
    return (
      <div className="min-h-screen bg-[#F2F2F7] px-4 py-10 safe-top">
        <div className="mx-auto max-w-md rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
          <div className="mb-2 flex items-center gap-2 text-[#FF3B30]">
            <ShieldAlert className="h-5 w-5" />
            <h1 className="text-[17px] font-bold text-[#1C1C1E]">Team Access Required</h1>
          </div>
          <p className="text-[14px] text-[#3C3C43]">
            Signed in as <strong>{unauthorizedEmail}</strong>, which is not yet on the{' '}
            <code className="rounded bg-[#F2F2F7] px-1 text-xs">ops_hub.team_members</code>{' '}
            allowlist. Ask Jordy to add your email under Settings → Authorized Team Members.
          </p>
          <button
            type="button"
            onClick={() => supabase.auth.signOut()}
            className="mt-4 h-12 w-full rounded-xl bg-[#007AFF] text-[15px] font-semibold text-white"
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
      <div className="flex min-h-screen items-center justify-center bg-[#F2F2F7] text-[15px] text-[#8E8E93]">
        Syncing projects...
      </div>
    );
  }

  if (fetchError && projects.length === 0) {
    return (
      <div className="min-h-screen bg-[#F2F2F7] px-4 py-10">
        <div className="mx-auto max-w-md rounded-2xl bg-white p-5 shadow-[0_1px_3px_rgba(0,0,0,0.06)]">
          <h1 className="text-[17px] font-bold text-[#1C1C1E]">Connection Issue</h1>
          <p className="mt-1 text-[13px] text-[#FF3B30]">{fetchError}</p>
          <button
            type="button"
            onClick={loadAll}
            className="mt-4 h-11 w-full rounded-xl bg-[#007AFF] text-[15px] font-semibold text-white"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F2F2F7] text-[15px] text-[#8E8E93]">
        Loading profile...
      </div>
    );
  }

  const activeProject = projects.find((p) => p.id === selectedProjectId) || null;

  if (activeProject) {
    return (
      <ProjectWorkspace
        project={activeProject}
        allProjects={projects}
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
