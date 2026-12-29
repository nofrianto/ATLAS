import { ChevronLeft, ChevronRight, FileQuestion, ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { FORMAT_LABEL } from '../domain/labels';
import type { FileFormat } from '../domain/types';
import { readDocx, readPptx, readXlsx, type DocBlock, type SheetData, type SlideData } from '../intake/ooxml';
import { IconButton } from './kit';

type Loaded =
  | { kind: 'pages'; count: number; render: (page: number) => Promise<HTMLCanvasElement>; dispose: () => void }
  | { kind: 'image'; url: string }
  | { kind: 'doc'; blocks: DocBlock[] }
  | { kind: 'sheets'; sheets: SheetData[] }
  | { kind: 'slides'; slides: SlideData[] }
  | { kind: 'text'; text: string }
  | { kind: 'none' }
  | { kind: 'error'; message: string };

async function load(blob: Blob, format: FileFormat): Promise<Loaded> {
  switch (format) {
    case 'pdf': {
      const { openPdf, renderPdfPage } = await import('../intake/pdf');
      const doc = await openPdf(await blob.arrayBuffer());
      return {
        kind: 'pages',
        count: doc.numPages,
        render: (page) => renderPdfPage(doc, page, { width: 1600 }),
        dispose: () => void doc.loadingTask.destroy(),
      };
    }
    case 'tiff': {
      const { openTiff } = await import('../intake/image');
      const tiff = await openTiff(await blob.arrayBuffer());
      return { kind: 'pages', count: tiff.pageCount, render: (page) => Promise.resolve(tiff.renderPage(page - 1)), dispose: () => {} };
    }
    case 'jpg':
    case 'png':
    case 'gambar':
      return { kind: 'image', url: URL.createObjectURL(blob) };
    case 'docx':
      return { kind: 'doc', blocks: readDocx(new Uint8Array(await blob.arrayBuffer())) };
    case 'xlsx':
      return { kind: 'sheets', sheets: readXlsx(new Uint8Array(await blob.arrayBuffer())) };
    case 'pptx':
      return { kind: 'slides', slides: readPptx(new Uint8Array(await blob.arrayBuffer())) };
    case 'teks':
      return { kind: 'text', text: (await blob.text()).slice(0, 200_000) };
    default:
      return { kind: 'none' };
  }
}

const release = (loaded: Loaded | null) => {
  if (loaded?.kind === 'pages') loaded.dispose();
  if (loaded?.kind === 'image') URL.revokeObjectURL(loaded.url);
};

export function FilePreview({ blob, format, name }: { blob: Blob; format: FileFormat; name: string }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  useEffect(() => {
    let active = true;
    let current: Loaded | null = null;
    load(blob, format)
      .catch((error: unknown): Loaded => ({
        kind: 'error',
        message:
          error instanceof Error && error.name === 'PasswordException'
            ? 'PDF ini dikunci kata sandi. Unduh file untuk membukanya.'
            : 'File tidak bisa ditampilkan. Unduh file untuk membukanya di aplikasi lain.',
      }))
      .then((result) => {
        current = result;
        if (active) setLoaded(result);
        else release(result);
      });
    return () => {
      active = false;
      release(current);
      setLoaded(null);
    };
  }, [blob, format]);

  if (!loaded) return <Message>Memuat pratinjau…</Message>;
  switch (loaded.kind) {
    case 'pages':
      return <PageViewer count={loaded.count} render={loaded.render} name={name} />;
    case 'image':
      return (
        <Zoomable label={name}>
          {(zoom) => <img src={loaded.url} alt={`Pratinjau ${name}`} style={{ width: `${zoom * 100}%` }} className="mx-auto max-w-none bg-white" />}
        </Zoomable>
      );
    case 'doc':
      return (
        <TextFrame note="Pratinjau isi teks. Tata letak dan gambar asli tidak ditampilkan.">
          {loaded.blocks.map((block, i) =>
            block.type === 'table' ? (
              <Grid key={i} rows={block.rows} />
            ) : block.type === 'heading' ? (
              <h3 key={i} className="mt-4 mb-1.5 font-semibold">{block.text}</h3>
            ) : (
              <p key={i} className="mb-2 max-w-prose whitespace-pre-wrap">{block.text}</p>
            ),
          )}
        </TextFrame>
      );
    case 'sheets':
      return <Sheets sheets={loaded.sheets} />;
    case 'slides':
      return (
        <TextFrame note="Pratinjau teks tiap salindia. Desain asli tidak ditampilkan.">
          <ol className="space-y-3">
            {loaded.slides.map((slide) => (
              <li key={slide.number} className="rounded-md border p-4">
                <p className="mb-1 text-xs text-muted">Salindia {slide.number}</p>
                {slide.lines.map((line, i) => (
                  <p key={i} className={i === 0 ? 'mb-1 font-semibold' : ''}>{line}</p>
                ))}
                {slide.lines.length === 0 && <p className="text-muted">Tidak ada teks</p>}
              </li>
            ))}
          </ol>
        </TextFrame>
      );
    case 'text':
      return (
        <TextFrame>
          <pre className="font-mono text-xs whitespace-pre-wrap">{loaded.text}</pre>
        </TextFrame>
      );
    case 'none':
      return (
        <Message>
          <FileQuestion size={28} className="mx-auto mb-2" aria-hidden />
          Pratinjau belum tersedia untuk format {FORMAT_LABEL[format].toLowerCase()} ini. File asli tetap tersimpan dan bisa diunduh.
        </Message>
      );
    case 'error':
      return <Message>{loaded.message}</Message>;
  }
}

const Message = ({ children }: { children: ReactNode }) => (
  <div className="grid h-full min-h-64 place-items-center px-6 text-center text-muted">
    <div className="max-w-sm">{children}</div>
  </div>
);

const TextFrame = ({ note, children }: { note?: string; children: ReactNode }) => (
  <div className="h-full overflow-auto bg-surface p-5">
    {note && <p className="mb-3 text-xs text-muted">{note}</p>}
    {children}
  </div>
);

const Grid = ({ rows }: { rows: string[][] }) => (
  <table className="mb-3 border-collapse text-xs">
    <tbody>
      {rows.map((row, i) => (
        <tr key={i}>
          {row.map((cell, j) => (
            <td key={j} className="border px-2 py-1 align-top whitespace-pre-wrap">{cell}</td>
          ))}
        </tr>
      ))}
    </tbody>
  </table>
);

function Sheets({ sheets }: { sheets: SheetData[] }) {
  const [active, setActive] = useState(0);
  const sheet = sheets[active];
  if (!sheet) return <Message>Buku kerja ini kosong</Message>;
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 overflow-x-auto border-b bg-surface px-2 py-1.5">
        {sheets.map((s, i) => (
          <button
            key={s.name}
            type="button"
            aria-pressed={i === active}
            onClick={() => setActive(i)}
            className={`h-7 shrink-0 rounded px-2.5 text-[13px] ${i === active ? 'bg-tint font-medium' : 'text-muted hover:text-ink'}`}
          >
            {s.name}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto bg-surface p-3">
        <Grid rows={sheet.rows.slice(0, 200)} />
        {sheet.rows.length > 200 && <p className="text-xs text-muted">Menampilkan 200 baris pertama.</p>}
      </div>
    </div>
  );
}

function Zoomable({ label, controls, children }: { label: string; controls?: ReactNode; children: (zoom: number) => ReactNode }) {
  const [zoom, setZoom] = useState(1);
  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b bg-surface px-2 py-1">
        <div className="flex items-center">{controls}</div>
        <div className="flex items-center">
          <IconButton icon={ZoomOut} label="Perkecil" disabled={zoom <= 0.5} onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))} />
          <span className="w-11 text-center text-xs tabular-nums">{Math.round(zoom * 100)}%</span>
          <IconButton icon={ZoomIn} label="Perbesar" disabled={zoom >= 3} onClick={() => setZoom((z) => Math.min(3, z + 0.25))} />
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-4" tabIndex={0} role="region" aria-label={`Pratinjau ${label}`}>
        {children(zoom)}
      </div>
    </div>
  );
}

function PageViewer({ count, render, name }: { count: number; render: (page: number) => Promise<HTMLCanvasElement>; name: string }) {
  const [page, setPage] = useState(1);
  return (
    <Zoomable
      label={name}
      controls={
        <>
          <IconButton icon={ChevronLeft} label="Halaman sebelumnya" disabled={page === 1} onClick={() => setPage(page - 1)} />
          <span className="text-xs tabular-nums">
            {page} / {count}
          </span>
          <IconButton icon={ChevronRight} label="Halaman berikutnya" disabled={page === count} onClick={() => setPage(page + 1)} />
        </>
      }
    >
      {(zoom) => (
        <div style={{ width: `${zoom * 100}%` }} className="mx-auto">
          <PageCanvas key={page} page={page} render={render} label={`${name}, halaman ${page}`} />
        </div>
      )}
    </Zoomable>
  );
}

function PageCanvas({ page, render, label }: { page: number; render: (page: number) => Promise<HTMLCanvasElement>; label: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    render(page)
      .then((canvas) => {
        if (!active || !host.current) return;
        canvas.className = 'block h-auto w-full bg-white shadow-sm';
        canvas.setAttribute('role', 'img');
        canvas.setAttribute('aria-label', label);
        host.current.replaceChildren(canvas);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [page, render, label]);
  if (failed) return <Message>Halaman ini tidak bisa ditampilkan.</Message>;
  return <div ref={host} className="min-h-64" />;
}
