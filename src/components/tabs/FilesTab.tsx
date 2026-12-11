import { useEffect, useState } from 'react';
import { Camera, ExternalLink, FileText, Trash2, Upload, X } from 'lucide-react';
import type { DocTag, OpsFile, OpsLocation, OpsProject, OpsTeamMember } from '../../lib/types';
import { formatShortDate, OPS_BUCKET, supabase } from '../../lib/supabase';
import { callOpsApi } from '../../lib/opsApi';

interface FilesTabProps {
  project: OpsProject;
  locations: OpsLocation[];
  files: OpsFile[];
  currentUser: OpsTeamMember;
  onRefresh: () => Promise<void>;
}

type TagFilter = 'all' | 'receipt' | 'quote' | 'document';

export default function FilesTab({
  project,
  locations,
  files,
  currentUser,
  onRefresh,
}: FilesTabProps) {
  const [filter, setFilter] = useState<TagFilter>('all');
  const [uploadTag, setUploadTag] = useState<DocTag>('receipt');
  const [locationId, setLocationId] = useState<string>('');
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [noteInput, setNoteInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [previewPhoto, setPreviewPhoto] = useState<{ url: string; name: string } | null>(null);

  useEffect(() => {
    let active = true;
    const loadUrls = async () => {
      if (files.length === 0) return;
      const next: Record<string, string> = {};
      await Promise.all(
        files.map(async (f) => {
          const { data } = await supabase.storage
            .from(OPS_BUCKET)
            .createSignedUrl(f.storage_path, 3600);
          if (data?.signedUrl) next[f.id] = data.signedUrl;
        })
      );
      if (active) setSignedUrls(next);
    };
    loadUrls();
    return () => {
      active = false;
    };
  }, [files]);

  const handleUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    fileType: 'photo' | 'document'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    setError(null);

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `${project.id}/${Date.now()}_${safeName}`;

    const { error: uploadErr } = await supabase.storage
      .from(OPS_BUCKET)
      .upload(storagePath, file, { contentType: file.type, upsert: false });

    if (uploadErr) {
      setError(uploadErr.message);
      setUploading(false);
      return;
    }

    try {
      await callOpsApi('create_file', {
        project_id: project.id,
        location_id: locationId || null,
        doc_tag: uploadTag,
        file_name: file.name,
        storage_path: storagePath,
        file_type: fileType,
        mime_type: file.type || '',
        size_bytes: file.size || 0,
        uploaded_by: currentUser.display_name,
        notes: noteInput.trim(),
      });
      setNoteInput('');
      await onRefresh();
    } catch (rowErr) {
      setError(rowErr instanceof Error ? rowErr.message : 'Unable to save file record');
    }
    setUploading(false);
  };

  const handleDelete = async (f: OpsFile) => {
    if (!window.confirm(`Delete ${f.file_name}?`)) return;
    await supabase.storage.from(OPS_BUCKET).remove([f.storage_path]);
    await callOpsApi('delete_file', { id: f.id });
    await onRefresh();
  };

  const locNameById = new Map(locations.map((l) => [l.id, l.name]));

  const filtered = files.filter((f) => {
    if (filter === 'all') return true;
    if (filter === 'receipt') return f.doc_tag === 'receipt';
    if (filter === 'quote') return f.doc_tag === 'quote';
    return f.file_type === 'document' || f.doc_tag === 'permit' || f.doc_tag === 'document';
  });

  const photos = filtered.filter((f) => f.file_type === 'photo');
  const docs = filtered.filter((f) => f.file_type === 'document');

  return (
    <div className="space-y-3.5">
      <div className="grid grid-cols-4 gap-0.5 rounded-[10px] bg-[#767680]/15 p-0.5 text-[12px] font-semibold">
        {(
          [
            ['all', 'All'],
            ['receipt', 'Receipts'],
            ['quote', 'Quotes'],
            ['document', 'Docs'],
          ] as [TagFilter, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setFilter(key)}
            className={`h-8 rounded-[8px] transition ${
              filter === key ? 'bg-white text-[#1C1C1E] shadow-sm' : 'text-[#3C3C43]/70'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="space-y-2.5 rounded-2xl bg-white p-3.5 shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
        <div className="grid grid-cols-2 gap-2">
          <select
            value={uploadTag}
            onChange={(e) => setUploadTag(e.target.value as DocTag)}
            className="h-10 rounded-xl bg-[#F2F2F7] px-3 text-[14px] font-medium outline-none"
          >
            <option value="receipt">Tag: Receipt</option>
            <option value="quote">Tag: Quote</option>
            <option value="permit">Tag: Permit</option>
            <option value="photo">Tag: Site Photo</option>
            <option value="document">Tag: Document</option>
          </select>
          <select
            value={locationId}
            onChange={(e) => setLocationId(e.target.value)}
            className="h-10 rounded-xl bg-[#F2F2F7] px-3 text-[14px] font-medium outline-none"
          >
            <option value="">All / General</option>
            {locations.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </div>

        <input
          value={noteInput}
          onChange={(e) => setNoteInput(e.target.value)}
          placeholder="Caption (e.g. NWRB OR #12345, Rig Quote)..."
          className="h-11 w-full rounded-xl bg-[#F2F2F7] px-3.5 text-[16px] outline-none placeholder:text-[#8E8E93]"
        />

        <div className="grid grid-cols-2 gap-2.5">
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#007AFF] text-[14px] font-semibold text-white active:opacity-80">
            <Camera className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : 'Snap Photo'}</span>
            <input
              type="file"
              accept="image/*"
              disabled={uploading}
              onChange={(e) => handleUpload(e, 'photo')}
              className="hidden"
            />
          </label>
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#F2F2F7] text-[14px] font-semibold text-[#007AFF] active:opacity-80">
            <Upload className="h-4 w-4" />
            <span>{uploading ? 'Uploading...' : 'Upload File'}</span>
            <input
              type="file"
              accept=".pdf,.doc,.docx,.xls,.xlsx,.csv,.txt,.png,.jpg,.jpeg,.webp"
              disabled={uploading}
              onChange={(e) => handleUpload(e, 'document')}
              className="hidden"
            />
          </label>
        </div>
        {error && (
          <div className="rounded-xl bg-[#FF3B30]/10 px-3 py-2 text-[13px] text-[#D70015]">
            {error}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          Photos &amp; Receipt Images ({photos.length})
        </h3>
        {photos.length === 0 ? (
          <div className="rounded-2xl bg-white p-4 text-center text-[13px] text-[#8E8E93] shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            No photos in this filter yet.
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            {photos.map((p) => {
              const url = signedUrls[p.id];
              const locName = p.location_id ? locNameById.get(p.location_id) : null;
              return (
                <div
                  key={p.id}
                  className="overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]"
                >
                  <button
                    type="button"
                    onClick={() => url && setPreviewPhoto({ url, name: p.file_name })}
                    className="block aspect-square w-full bg-[#F2F2F7]"
                  >
                    {url ? (
                      <img src={url} alt={p.file_name} className="h-full w-full object-cover" />
                    ) : (
                      <div className="flex h-full items-center justify-center text-[12px] text-[#8E8E93]">
                        Loading...
                      </div>
                    )}
                  </button>
                  <div className="flex items-center justify-between gap-1 p-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-[12px] font-semibold text-[#1C1C1E]">
                        {p.notes || p.file_name}
                      </div>
                      <div className="truncate text-[10.5px] text-[#8E8E93]">
                        {p.doc_tag}
                        {locName ? ` · ${locName}` : ''} · {formatShortDate(p.created_at)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(p)}
                      className="p-1 text-[#C7C7CC] hover:text-[#FF3B30]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div>
        <h3 className="mb-1.5 px-1 text-[11px] font-semibold uppercase tracking-wide text-[#8E8E93]">
          PDFs &amp; Documents ({docs.length})
        </h3>
        {docs.length === 0 ? (
          <div className="rounded-2xl bg-white p-4 text-center text-[13px] text-[#8E8E93] shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            No PDFs or spreadsheets in this filter yet.
          </div>
        ) : (
          <div className="divide-y divide-black/[0.06] overflow-hidden rounded-2xl bg-white shadow-[0_1px_2px_rgba(0,0,0,0.05)]">
            {docs.map((d) => {
              const url = signedUrls[d.id];
              const locName = d.location_id ? locNameById.get(d.location_id) : null;
              return (
                <div key={d.id} className="flex items-center justify-between gap-3 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#007AFF]/10 text-[#007AFF]">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate text-[14px] font-semibold text-[#1C1C1E]">
                        {d.file_name}
                      </div>
                      <div className="truncate text-[11.5px] text-[#8E8E93]">
                        {d.doc_tag}
                        {locName ? ` · ${locName}` : ''}
                        {d.notes ? ` · ${d.notes}` : ''} · {formatShortDate(d.created_at)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {url && (
                      <a
                        href={url}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F2F2F7] text-[#007AFF]"
                      >
                        <ExternalLink className="h-4 w-4" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => handleDelete(d)}
                      className="flex h-9 w-9 items-center justify-center rounded-full text-[#C7C7CC] hover:text-[#FF3B30]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {previewPhoto && (
        <div className="fixed inset-0 z-50 flex flex-col bg-black/95 p-4 safe-top safe-bottom">
          <div className="flex items-center justify-between text-white">
            <span className="truncate text-[15px] font-medium">{previewPhoto.name}</span>
            <button
              type="button"
              onClick={() => setPreviewPhoto(null)}
              className="rounded-full bg-white/15 p-2"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 items-center justify-center overflow-hidden py-4">
            <img
              src={previewPhoto.url}
              alt={previewPhoto.name}
              className="max-h-full max-w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
