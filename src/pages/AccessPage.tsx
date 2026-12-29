import { Check, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { PERMISSION_LABEL, ROLES, type Permission } from '../domain/access';
import { ROLE_LABEL, SECURITY_LABEL, UNITS } from '../domain/labels';
import type { RoleId, User } from '../domain/types';
import { newUuid } from '../domain/uuid';
import { service } from '../services';
import { useApp } from '../ui/app-state';
import { Button, Dialog, Field, IconButton, Notice, PageHeader, Panel, Tag } from '../ui/kit';
import { UnitSelect } from '../ui/MetadataForm';
import { ReasonDialog } from '../ui/shared';

const ROLE_IDS = Object.keys(ROLES) as RoleId[];

export function AccessPage() {
  const { users, user, can, run } = useApp();
  const [editing, setEditing] = useState<User | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  const editable = can('akses.kelola');

  return (
    <>
      <PageHeader
        title="Akses dan peran"
        actions={
          editable && (
            <Button variant="primary" icon={Plus} onClick={() => setEditing({ id: newUuid(), name: '', role: 'pengguna', unit: UNITS[0] })}>
              Tambah pengguna
            </Button>
          )
        }
      />
      <div className="space-y-5">
        <Notice tone="warn">
          Versi ini belum punya login. Peran disimulasikan di browser untuk mencoba alur kerja, dan belum melindungi data dari orang yang memakai
          perangkat ini.
        </Notice>

        <Panel title="Pengguna" flush>
          <table className="table-compact">
            <thead>
              <tr>
                <th>Nama</th>
                <th>Peran</th>
                <th className="hidden sm:table-cell">Unit kerja</th>
                {editable && <th><span className="sr-only">Tindakan</span></th>}
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="w-full">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 font-medium">
                      {u.name} {u.id === user.id && <Tag>Sedang dipakai</Tag>}
                    </span>
                  </td>
                  <td className="sm:whitespace-nowrap">{ROLE_LABEL[u.role]}</td>
                  <td className="hidden whitespace-nowrap sm:table-cell">{u.unit}</td>
                  {editable && (
                    <td className="whitespace-nowrap max-sm:px-1">
                      <IconButton icon={Pencil} label={`Ubah ${u.name}`} onClick={() => setEditing(u)} />
                      <IconButton icon={Trash2} label={`Hapus ${u.name}`} disabled={u.id === user.id} onClick={() => setDeleting(u)} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Izin tiap peran" flush>
          <table className="table-compact">
            <thead>
              <tr>
                <th>Izin</th>
                {ROLE_IDS.map((r) => (
                  <th key={r} className="text-center whitespace-normal!">
                    {ROLE_LABEL[r]}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(Object.entries(PERMISSION_LABEL) as [Permission, string][]).map(([permission, label]) => (
                <tr key={permission}>
                  <td className="min-w-56">{label}</td>
                  {ROLE_IDS.map((r) => {
                    const allowed = ROLES[r].permissions.includes(permission);
                    return (
                      <td key={r} className="text-center">
                        {allowed ? <Check size={17} className="mx-auto text-link" aria-label="Ya" /> : <Minus size={15} className="mx-auto text-line-strong" aria-label="Tidak" />}
                      </td>
                    );
                  })}
                </tr>
              ))}
              <tr>
                <td>Melihat arsip sampai klasifikasi</td>
                {ROLE_IDS.map((r) => (
                  <td key={r} className="text-center">
                    {SECURITY_LABEL[ROLES[r].clearance]}
                    {ROLES[r].ownUnitOnly && <p className="text-xs text-muted">di luar Biasa, hanya unit sendiri</p>}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </Panel>
      </div>

      {editing && <UserForm initial={editing} onClose={() => setEditing(null)} onSave={(u) => run(() => service.saveUser(user, u), 'Pengguna disimpan')} />}
      {deleting && (
        <ReasonDialog
          title={`Hapus ${deleting.name}?`}
          description="Riwayat tindakannya di jejak audit tetap tersimpan."
          label={null}
          danger
          confirmLabel="Hapus pengguna"
          onClose={() => setDeleting(null)}
          onConfirm={() => run(() => service.deleteUser(user, deleting), 'Pengguna dihapus')}
        />
      )}
    </>
  );
}

function UserForm({ initial, onSave, onClose }: { initial: User; onSave: (u: User) => Promise<boolean>; onClose: () => void }) {
  const [value, setValue] = useState(initial);
  return (
    <Dialog
      title={initial.name ? `Ubah ${initial.name}` : 'Tambah pengguna'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Batal</Button>
          <Button variant="primary" disabled={!value.name.trim() || !value.unit} onClick={async () => (await onSave(value)) && onClose()}>
            Simpan
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Nama" required>
          <input className="control" value={value.name} onChange={(e) => setValue({ ...value, name: e.target.value })} />
        </Field>
        <Field label="Peran">
          <select className="control" value={value.role} onChange={(e) => setValue({ ...value, role: e.target.value as RoleId })}>
            {ROLE_IDS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABEL[r]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Unit kerja" required>
          <UnitSelect value={value.unit} onChange={(unit) => setValue({ ...value, unit })} />
        </Field>
      </div>
    </Dialog>
  );
}
