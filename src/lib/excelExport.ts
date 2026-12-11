import * as XLSX from 'xlsx';
import type {
  OpsContact,
  OpsCost,
  OpsLocation,
  OpsProject,
  OpsTask,
  OpsTaskSection,
  OpsTaskStep,
} from './types';
import { formatShortDate } from './supabase';

export interface ExportBundle {
  projects: OpsProject[];
  tasks: OpsTask[];
  sections: OpsTaskSection[];
  steps: OpsTaskStep[];
  contacts: OpsContact[];
  locations: OpsLocation[];
  costs: OpsCost[];
}

export function downloadMasterExcel(bundle: ExportBundle) {
  const wb = XLSX.utils.book_new();

  const summaryRows = bundle.projects.map((p) => {
    const pTasks = bundle.tasks.filter((t) => t.project_id === p.id);
    const doneTasks = pTasks.filter((t) => t.is_completed).length;
    const permits = pTasks.filter((t) => t.category === 'permit').length;
    const pCosts = bundle.costs.filter((c) => c.project_id === p.id);
    const totalPhp = pCosts
      .filter((c) => c.currency === 'PHP')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    const totalUsd = pCosts
      .filter((c) => c.currency === 'USD')
      .reduce((s, c) => s + Number(c.amount || 0), 0);
    return {
      Project: p.name,
      Region: p.country_region,
      'Default Currency': p.default_currency,
      'Total Tasks': pTasks.length,
      'Completed Tasks': doneTasks,
      'Permits Tracked': permits,
      'PHP Costs': totalPhp,
      'USD Costs': totalUsd,
      'FX Rate (PHP/USD)': p.exchange_rate_php,
      Notes: p.notes,
    };
  });
  const summarySheet = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Dashboard');

  for (const p of bundle.projects) {
    const rows: Record<string, string | number>[] = [];
    const pTasks = bundle.tasks
      .filter((t) => t.project_id === p.id)
      .sort((a, b) => a.sort_order - b.sort_order);

    for (const task of pTasks) {
      rows.push({
        Level: task.category === 'permit' ? 'PERMIT' : 'TASK',
        Task: task.title,
        Section: '',
        Step: '',
        Status: task.status,
        Done: task.is_completed ? '☑' : '☐',
        'Completed By': task.completed_by ?? '',
        'Completed Date': formatShortDate(task.completed_at),
        Agency: task.agency,
        'Fee Est': task.fee_estimate ?? '',
        Currency: task.fee_estimate != null ? task.fee_currency : '',
        Notes: task.notes,
      });

      const secs = bundle.sections
        .filter((s) => s.task_id === task.id)
        .sort((a, b) => a.sort_order - b.sort_order);

      for (const sec of secs) {
        const steps = bundle.steps
          .filter((st) => st.section_id === sec.id)
          .sort((a, b) => a.sort_order - b.sort_order);
        if (steps.length === 0) {
          rows.push({
            Level: 'SECTION',
            Task: task.title,
            Section: sec.title,
            Step: '',
            Status: '',
            Done: '',
            'Completed By': '',
            'Completed Date': '',
            Agency: '',
            'Fee Est': '',
            Currency: '',
            Notes: sec.notes,
          });
        } else {
          for (const st of steps) {
            rows.push({
              Level: 'STEP',
              Task: task.title,
              Section: sec.title,
              Step: st.title,
              Status: st.is_completed ? 'done' : 'open',
              Done: st.is_completed ? '☑' : '☐',
              'Completed By': st.completed_by ?? '',
              'Completed Date': formatShortDate(st.completed_at),
              Agency: '',
              'Fee Est': '',
              Currency: '',
              Notes: st.notes,
            });
          }
        }
      }
    }

    const safeName = p.name.replace(/[\\/?*[\]:]/g, '').slice(0, 28) || 'Project';
    const sheet = XLSX.utils.json_to_sheet(
      rows.length ? rows : [{ Level: 'INFO', Task: 'No tasks yet' }]
    );
    XLSX.utils.book_append_sheet(wb, sheet, safeName);
  }

  const projectById = new Map(bundle.projects.map((p) => [p.id, p.name]));

  const dirRows = [
    ...bundle.contacts.map((c) => ({
      Project: projectById.get(c.project_id) ?? '',
      Type: 'Person',
      Name: c.name,
      'Role / Address': c.role_org,
      'Open Days': '',
      'Open Hours': '',
      Phone: c.phone,
      Email: c.email,
      Notes: c.notes,
    })),
    ...bundle.locations.map((l) => ({
      Project: projectById.get(l.project_id) ?? '',
      Type: 'Place',
      Name: l.name,
      'Role / Address': l.address,
      'Open Days': (l.open_days || []).join(', '),
      'Open Hours': l.open_hours,
      Phone: l.phone,
      Email: l.maps_url,
      Notes: l.notes,
    })),
  ];
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(dirRows.length ? dirRows : [{ Info: 'No contacts or locations' }]),
    'Contacts & Open Days'
  );

  const costRows = bundle.costs.map((c) => ({
    Project: projectById.get(c.project_id) ?? '',
    Item: c.title,
    Category: c.category,
    Currency: c.currency,
    Amount: Number(c.amount || 0),
    Status: c.status,
    'Paid By': c.paid_by ?? '',
    'Paid Date': c.paid_date ?? '',
    Notes: c.notes,
  }));
  XLSX.utils.book_append_sheet(
    wb,
    XLSX.utils.json_to_sheet(costRows.length ? costRows : [{ Info: 'No costs yet' }]),
    'Costs & Budget'
  );

  const dateStr = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `366_Business_Projects_Master_${dateStr}.xlsx`);
}
