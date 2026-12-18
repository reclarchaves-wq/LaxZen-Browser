import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  ChevronRight,
  Download,
  ExternalLink,
  File,
  FilePlus2,
  FileText,
  Folder,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  parents?: string[];
}

interface PendingConfirmAction {
  type: 'delete' | 'rename';
  title: string;
  description: string;
  confirmLabel: string;
  files: DriveFileItem[];
  newName?: string;
}

interface GoogleDriveWorkspaceProps {
  isCheckingAuth: boolean;
  needsAuth: boolean;
  user: User | null;
  accessToken: string | null;
  isSigningIn: boolean;
  authNotice: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onAuthExpired: () => void;
  onNotify: (msg: string) => void;
}

type DriveFilter = 'all' | 'folders' | 'docs' | 'images';

function formatBytes(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const n = Number(sizeStr);
  if (Number.isNaN(n) || n <= 0) return '—';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function getFriendlyType(mimeType: string): string {
  if (mimeType === 'application/vnd.google-apps.folder') return 'Folder';
  if (mimeType === 'application/vnd.google-apps.document') return 'Google Doc';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mimeType === 'application/vnd.google-apps.presentation') return 'Google Slides';
  if (mimeType.startsWith('image/')) return 'Image';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType.startsWith('text/')) return 'Text';
  return 'File';
}

export const GoogleDriveWorkspace: React.FC<GoogleDriveWorkspaceProps> = ({
  isCheckingAuth,
  needsAuth,
  user,
  accessToken,
  isSigningIn,
  authNotice,
  onSignIn,
  onSignOut,
  onAuthExpired,
  onNotify,
}) => {
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [filter, setFilter] = useState<DriveFilter>('all');
  const [folderStack, setFolderStack] = useState<{ id: string; name: string }[]>([
    { id: 'root', name: 'My Drive' },
  ]);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [pendingConfirm, setPendingConfirm] = useState<PendingConfirmAction | null>(null);
  const [isMutating, setIsMutating] = useState(false);

  // Create folder / text file modals
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [showNewNoteModal, setShowNewNoteModal] = useState(false);
  const [newNoteTitle, setNewNoteTitle] = useState('');
  const [newNoteBody, setNewNoteBody] = useState('');
  const [renameTarget, setRenameTarget] = useState<DriveFileItem | null>(null);
  const [renameValue, setRenameValue] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const currentFolder = folderStack[folderStack.length - 1];

  const fetchFiles = useCallback(async () => {
    if (!accessToken) return;
    setIsLoading(true);
    setApiError(null);

    try {
      const clauses: string[] = ['trashed = false'];
      if (searchQuery.trim()) {
        const escaped = searchQuery.trim().replace(/'/g, "\\'");
        clauses.push(`name contains '${escaped}'`);
      } else {
        clauses.push(`'${currentFolder.id}' in parents`);
      }

      if (filter === 'folders') {
        clauses.push(`mimeType = 'application/vnd.google-apps.folder'`);
      } else if (filter === 'docs') {
        clauses.push(
          `(mimeType = 'application/vnd.google-apps.document' or mimeType = 'application/vnd.google-apps.spreadsheet' or mimeType = 'application/pdf' or mimeType contains 'text/')`
        );
      } else if (filter === 'images') {
        clauses.push(`mimeType contains 'image/'`);
      }

      const params = new URLSearchParams({
        q: clauses.join(' and '),
        pageSize: '50',
        orderBy: 'folder,modifiedTime desc',
        fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents)',
      });

      const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });

      if (res.status === 401) {
        onAuthExpired();
        return;
      }

      if (!res.ok) {
        const errPayload = (await res.json().catch(() => ({}))) as {
          error?: { message?: string };
        };
        throw new Error(errPayload.error?.message || `Drive API error (${res.status})`);
      }

      const data = (await res.json()) as { files?: DriveFileItem[] };
      setFiles(data.files || []);
      setSelectedIds({});
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not load Google Drive files.');
    } finally {
      setIsLoading(false);
    }
  }, [accessToken, currentFolder.id, filter, onAuthExpired, searchQuery]);

  useEffect(() => {
    if (!needsAuth && accessToken) {
      fetchFiles();
    } else {
      setFiles([]);
    }
  }, [needsAuth, accessToken, fetchFiles]);

  const selectedFiles = useMemo(
    () => files.filter((f) => selectedIds[f.id]),
    [files, selectedIds]
  );

  const handleUploadLocalFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !accessToken) return;

    setIsMutating(true);
    try {
      const metadata = {
        name: file.name,
        parents: [currentFolder.id],
      };
      const form = new FormData();
      form.append(
        'metadata',
        new Blob([JSON.stringify(metadata)], { type: 'application/json' })
      );
      form.append('file', file);

      const res = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: form,
        }
      );

      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Upload failed (${res.status})`);

      onNotify(`Uploaded "${file.name}" to Google Drive`);
      fetchFiles();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to upload file');
    } finally {
      setIsMutating(false);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim() || !accessToken) return;
    setIsMutating(true);
    try {
      const res = await fetch('https://www.googleapis.com/drive/v3/files', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          name: newFolderName.trim(),
          mimeType: 'application/vnd.google-apps.folder',
          parents: [currentFolder.id],
        }),
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Could not create folder (${res.status})`);
      setShowNewFolderModal(false);
      setNewFolderName('');
      onNotify(`Created folder "${newFolderName.trim()}"`);
      fetchFiles();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Folder creation failed');
    } finally {
      setIsMutating(false);
    }
  };

  const handleCreateNoteFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteTitle.trim() || !accessToken) return;
    setIsMutating(true);
    try {
      const filename = newNoteTitle.trim().endsWith('.txt')
        ? newNoteTitle.trim()
        : `${newNoteTitle.trim()}.txt`;

      const form = new FormData();
      form.append(
        'metadata',
        new Blob(
          [
            JSON.stringify({
              name: filename,
              mimeType: 'text/plain',
              parents: [currentFolder.id],
            }),
          ],
          { type: 'application/json' }
        )
      );
      form.append('file', new Blob([newNoteBody], { type: 'text/plain' }));

      const res = await fetch(
        'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name',
        {
          method: 'POST',
          headers: { Authorization: `Bearer ${accessToken}` },
          body: form,
        }
      );
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Could not save note (${res.status})`);
      setShowNewNoteModal(false);
      setNewNoteTitle('');
      setNewNoteBody('');
      onNotify(`Saved "${filename}" to Google Drive`);
      fetchFiles();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to create Drive note');
    } finally {
      setIsMutating(false);
    }
  };

  const handleDownloadFile = async (file: DriveFileItem) => {
    if (!accessToken) return;
    try {
      const isGoogleDoc = file.mimeType.startsWith('application/vnd.google-apps.');
      const url = isGoogleDoc
        ? `https://www.googleapis.com/drive/v3/files/${file.id}/export?mimeType=application/pdf`
        : `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media`;

      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (res.status === 401) {
        onAuthExpired();
        return;
      }
      if (!res.ok) throw new Error(`Download failed (${res.status})`);

      const blob = await res.blob();
      const objUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = objUrl;
      a.download = isGoogleDoc ? `${file.name}.pdf` : file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objUrl);
      onNotify(`Downloaded "${file.name}"`);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Could not download file');
    }
  };

  const executeConfirmedAction = async () => {
    if (!pendingConfirm || !accessToken) return;
    setIsMutating(true);
    try {
      if (pendingConfirm.type === 'delete') {
        for (const item of pendingConfirm.files) {
          const res = await fetch(`https://www.googleapis.com/drive/v3/files/${item.id}`, {
            method: 'PATCH',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ trashed: true }),
          });
          if (res.status === 401) {
            onAuthExpired();
            return;
          }
          if (!res.ok) throw new Error(`Failed to move "${item.name}" to trash`);
        }
        onNotify(`Moved ${pendingConfirm.files.length} item(s) to Google Drive trash`);
      } else if (pendingConfirm.type === 'rename' && pendingConfirm.files[0] && pendingConfirm.newName) {
        const target = pendingConfirm.files[0];
        const res = await fetch(`https://www.googleapis.com/drive/v3/files/${target.id}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ name: pendingConfirm.newName }),
        });
        if (res.status === 401) {
          onAuthExpired();
          return;
        }
        if (!res.ok) throw new Error(`Failed to rename "${target.name}"`);
        onNotify(`Renamed to "${pendingConfirm.newName}"`);
      }
      setPendingConfirm(null);
      fetchFiles();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Operation failed');
      setPendingConfirm(null);
    } finally {
      setIsMutating(false);
    }
  };

  // Loading auth state
  if (isCheckingAuth) {
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 dark:bg-zinc-950 p-8">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <RefreshCw className="w-4 h-4 animate-spin text-blue-600" />
          <span>Checking Google Drive session...</span>
        </div>
      </div>
    );
  }

  // Signed-out connect screen (strictly no fake/seeded Drive data)
  if (needsAuth || !accessToken) {
    return (
      <div className="min-h-full flex items-center justify-center bg-slate-50 dark:bg-zinc-950 px-6 py-12">
        <div className="max-w-md w-full p-7 rounded-2xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 space-y-6 text-center">
          <div className="w-12 h-12 rounded-2xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 flex items-center justify-center mx-auto">
            <HardDrive className="w-6 h-6" />
          </div>

          <div className="space-y-2">
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">
              Connect Google Drive
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in with your Google account to browse, search, upload, download, and organize files directly inside LaxZen Browser, or save FairPlay audit reports to your Drive.
            </p>
          </div>

          {authNotice && (
            <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300 text-left">
              {authNotice}
            </div>
          )}

          <div className="pt-1 flex justify-center">
            <GoogleSignInButton
              onClick={onSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'Signing in...' : 'Sign in with Google'}
            />
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400">
            Access tokens stay in memory for your active session and are cleared automatically when you sign out.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-full bg-slate-50 dark:bg-zinc-950 text-slate-900 dark:text-slate-100 p-6 md:p-8">
      <div className="max-w-5xl mx-auto space-y-5">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-zinc-800 pb-4">
          <div className="flex items-center gap-3 min-w-0">
            <HardDrive className="w-6 h-6 text-blue-600 dark:text-blue-400 shrink-0" />
            <div className="min-w-0">
              <h1 className="text-xl font-bold truncate">Google Drive</h1>
              <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                {user?.displayName || 'Google Account'} · {user?.email}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={handleUploadLocalFile}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={isMutating}
              className="px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Upload File</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewFolderModal(true)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium flex items-center gap-1.5"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>New Folder</span>
            </button>
            <button
              type="button"
              onClick={() => setShowNewNoteModal(true)}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium flex items-center gap-1.5"
            >
              <FilePlus2 className="w-3.5 h-3.5" />
              <span>New Note</span>
            </button>
            <button
              type="button"
              onClick={fetchFiles}
              aria-label="Refresh Drive files"
              className="p-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800"
            >
              <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onSignOut}
              className="px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-xs font-medium text-slate-600 dark:text-slate-300 flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign out</span>
            </button>
          </div>
        </div>

        {/* Search, Filter & Breadcrumbs */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-1 flex-wrap text-xs">
            {folderStack.map((crumb, idx) => (
              <React.Fragment key={crumb.id}>
                {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-400" />}
                <button
                  type="button"
                  onClick={() => setFolderStack((prev) => prev.slice(0, idx + 1))}
                  className={`px-2 py-1 rounded-md font-medium ${
                    idx === folderStack.length - 1
                      ? 'text-slate-900 dark:text-white bg-slate-200/70 dark:bg-zinc-800'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {crumb.name}
                </button>
              </React.Fragment>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Drive..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs w-52 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-zinc-800 rounded-lg">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'folders', label: 'Folders' },
                  { id: 'docs', label: 'Docs' },
                  { id: 'images', label: 'Images' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                    filter === tab.id
                      ? 'bg-white dark:bg-zinc-900 text-slate-900 dark:text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Bulk selection bar */}
        {selectedFiles.length > 0 && (
          <div className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 flex items-center justify-between gap-4 text-xs">
            <span className="font-medium">
              {selectedFiles.length} item{selectedFiles.length === 1 ? '' : 's'} selected
            </span>
            <button
              type="button"
              onClick={() =>
                setPendingConfirm({
                  type: 'delete',
                  title: `Move ${selectedFiles.length} item(s) to Google Drive trash?`,
                  description: `Selected: ${selectedFiles.map((f) => f.name).join(', ')}`,
                  confirmLabel: 'Move to Trash',
                  files: selectedFiles,
                })
              }
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Trash Selected</span>
            </button>
          </div>
        )}

        {apiError && (
          <div className="p-4 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{apiError}</span>
            </div>
            <button
              type="button"
              onClick={fetchFiles}
              className="px-3 py-1 rounded bg-rose-600 text-white font-semibold shrink-0"
            >
              Retry
            </button>
          </div>
        )}

        {/* File Table */}
        <div className="rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 overflow-hidden">
          {isLoading ? (
            <div className="divide-y divide-slate-200 dark:divide-zinc-800">
              {[1, 2, 3, 4, 5].map((n) => (
                <div key={n} className="px-4 py-3.5 flex items-center gap-4 animate-pulse">
                  <div className="w-4 h-4 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="h-4 w-56 rounded bg-slate-200 dark:bg-zinc-800" />
                  <div className="ml-auto h-3 w-20 rounded bg-slate-100 dark:bg-zinc-800" />
                </div>
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <div className="text-sm font-medium text-slate-800 dark:text-slate-200">
                No files found here
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {searchQuery
                  ? 'Try a different search query or clear your filter.'
                  : 'Upload a file, create a folder, or add a note to this Drive folder.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-zinc-800/70 text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-zinc-800">
                  <tr>
                    <th className="w-10 px-4 py-2.5 text-left">
                      <input
                        type="checkbox"
                        aria-label="Select all files"
                        checked={files.length > 0 && selectedFiles.length === files.length}
                        onChange={(e) => {
                          if (e.target.checked) {
                            const all: Record<string, boolean> = {};
                            files.forEach((f) => {
                              all[f.id] = true;
                            });
                            setSelectedIds(all);
                          } else {
                            setSelectedIds({});
                          }
                        }}
                        className="accent-blue-600"
                      />
                    </th>
                    <th className="px-3 py-2.5 text-left font-medium">Name</th>
                    <th className="px-3 py-2.5 text-left font-medium">Type</th>
                    <th className="px-3 py-2.5 text-right font-medium">Size</th>
                    <th className="px-3 py-2.5 text-right font-medium">Modified</th>
                    <th className="px-4 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-zinc-800">
                  {files.map((file) => {
                    const isFolder = file.mimeType === 'application/vnd.google-apps.folder';
                    const isImage = file.mimeType.startsWith('image/');
                    const isDoc =
                      file.mimeType.includes('document') ||
                      file.mimeType.includes('text/') ||
                      file.mimeType === 'application/pdf';

                    return (
                      <tr
                        key={file.id}
                        className="hover:bg-slate-50/80 dark:hover:bg-zinc-800/40 transition-colors"
                      >
                        <td className="px-4 py-2.5">
                          <input
                            type="checkbox"
                            aria-label={`Select ${file.name}`}
                            checked={Boolean(selectedIds[file.id])}
                            onChange={(e) =>
                              setSelectedIds((prev) => ({
                                ...prev,
                                [file.id]: e.target.checked,
                              }))
                            }
                            className="accent-blue-600"
                          />
                        </td>
                        <td className="px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (isFolder) {
                                setSearchQuery('');
                                setFolderStack((prev) => [
                                  ...prev,
                                  { id: file.id, name: file.name },
                                ]);
                              } else if (file.webViewLink) {
                                window.open(file.webViewLink, '_blank', 'noopener,noreferrer');
                              }
                            }}
                            className="flex items-center gap-2.5 text-left font-medium text-slate-900 dark:text-slate-100 hover:text-blue-600 dark:hover:text-blue-400"
                          >
                            {isFolder ? (
                              <Folder className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                            ) : isImage ? (
                              <ImageIcon className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            ) : isDoc ? (
                              <FileText className="w-4 h-4 text-slate-500 shrink-0" />
                            ) : (
                              <File className="w-4 h-4 text-slate-400 shrink-0" />
                            )}
                            <span className="truncate max-w-[260px] md:max-w-[360px]">
                              {file.name}
                            </span>
                          </button>
                        </td>
                        <td className="px-3 py-2.5 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {getFriendlyType(file.mimeType)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {formatBytes(file.size)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                          {file.modifiedTime
                            ? new Date(file.modifiedTime).toLocaleDateString()
                            : '—'}
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {!isFolder && (
                              <button
                                type="button"
                                onClick={() => handleDownloadFile(file)}
                                title="Download"
                                className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-700 text-slate-600 dark:text-slate-300"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Open in Google Drive"
                                className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-700 text-slate-600 dark:text-slate-300 inline-flex"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setRenameTarget(file);
                                setRenameValue(file.name);
                              }}
                              title="Rename"
                              className="p-1.5 rounded hover:bg-slate-200/70 dark:hover:bg-zinc-700 text-slate-600 dark:text-slate-300"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingConfirm({
                                  type: 'delete',
                                  title: `Move "${file.name}" to Google Drive trash?`,
                                  description:
                                    'This moves the item to your Google Drive Trash where it may be permanently removed later.',
                                  confirmLabel: 'Move to Trash',
                                  files: [file],
                                })
                              }
                              title="Move to trash"
                              className="p-1.5 rounded hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-500 hover:text-rose-600 dark:hover:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* New Folder Modal */}
      {showNewFolderModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateFolder}
            className="max-w-sm w-full p-5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-2xl"
          >
            <h2 className="text-sm font-bold">Create Google Drive Folder</h2>
            <input
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              autoFocus
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewFolderModal(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Create Folder
              </button>
            </div>
          </form>
        </div>
      )}

      {/* New Text Note Modal */}
      {showNewNoteModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateNoteFile}
            className="max-w-md w-full p-5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-2xl"
          >
            <h2 className="text-sm font-bold">Create Text File in Google Drive</h2>
            <input
              type="text"
              value={newNoteTitle}
              onChange={(e) => setNewNoteTitle(e.target.value)}
              placeholder="File name (e.g. notes.txt)"
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
            />
            <textarea
              rows={5}
              value={newNoteBody}
              onChange={(e) => setNewNoteBody(e.target.value)}
              placeholder="Write file contents..."
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNewNoteModal(false)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isMutating}
                className="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Save to Drive
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Input Modal -> routes to explicit Confirmation Dialog */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!renameValue.trim() || renameValue.trim() === renameTarget.name) {
                setRenameTarget(null);
                return;
              }
              const target = renameTarget;
              const nextName = renameValue.trim();
              setRenameTarget(null);
              setPendingConfirm({
                type: 'rename',
                title: `Rename "${target.name}" to "${nextName}"?`,
                description: 'This will update the file name directly in your Google Drive.',
                confirmLabel: 'Confirm Rename',
                files: [target],
                newName: nextName,
              });
            }}
            className="max-w-sm w-full p-5 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-2xl"
          >
            <h2 className="text-sm font-bold">Rename File</h2>
            <input
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              autoFocus
              required
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 bg-slate-50 dark:bg-zinc-950 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold"
              >
                Continue
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Explicit Confirmation Modal for Destructive / Mutating Drive Operations */}
      {pendingConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm Google Drive action"
        >
          <div className="max-w-md w-full p-6 rounded-xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {pendingConfirm.title}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {pendingConfirm.description}
                </p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPendingConfirm(null)}
                disabled={isMutating}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-zinc-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-zinc-800"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={executeConfirmedAction}
                disabled={isMutating}
                className={`px-4 py-2 rounded-lg text-white text-xs font-semibold disabled:opacity-50 ${
                  pendingConfirm.type === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {isMutating ? 'Applying...' : pendingConfirm.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
