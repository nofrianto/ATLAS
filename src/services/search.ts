import MiniSearch from 'minisearch';
import { useEffect, useMemo, useState } from 'react';
import { store } from '../data';
import type { ArchiveRecord } from '../domain/types';

const TEXT_LIMIT = 60_000;

export interface SearchHit {
  id: string;
  snippet: { before: string; match: string; after: string } | null;
}

export interface SearchIndex {
  search(query: string): SearchHit[];
}

/** Pencarian teks lengkap lokal: metadata dan isi dokumen, dengan awalan kata dan toleransi salah ketik. */
export function buildIndex(records: ArchiveRecord[], texts: Map<string, string>): SearchIndex {
  const index = new MiniSearch<Record<string, string>>({
    fields: ['id', 'title', 'documentNumber', 'tags', 'meta', 'text'],
    searchOptions: {
      boost: { id: 8, title: 5, documentNumber: 5, tags: 3, meta: 2 },
      prefix: (term) => term.length >= 2,
      fuzzy: (term) => (term.length >= 5 && !/\d/.test(term) ? 0.2 : false),
      combineWith: 'AND',
    },
  });
  index.addAll(
    records.map((r) => ({
      id: r.id,
      title: r.title,
      documentNumber: r.documentNumber,
      tags: r.tags.join(' '),
      meta: [r.description, r.documentType, r.unit, r.creator, r.classificationCode, ...r.files.map((f) => f.name)].join(' '),
      text: (texts.get(r.id) ?? '').slice(0, TEXT_LIMIT),
    })),
  );

  return {
    search(query) {
      return index.search(query).map((result) => {
        const term = Object.entries(result.match).find(([, fields]) => fields.includes('text'))?.[0];
        const onlyInText = Object.values(result.match).every((fields) => fields.every((f) => f === 'text'));
        return {
          id: String(result.id),
          snippet: term && onlyInText ? snippet(texts.get(String(result.id)) ?? '', term) : null,
        };
      });
    },
  };
}

function snippet(text: string, term: string): SearchHit['snippet'] {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  if (at < 0) return null;
  const clean = (value: string) => value.replace(/\s+/g, ' ');
  return {
    before: (at > 50 ? '…' : '') + clean(text.slice(Math.max(0, at - 50), at)),
    match: text.slice(at, at + term.length),
    after: `${clean(text.slice(at + term.length, at + term.length + 70))}…`,
  };
}

export function useSearchIndex(records: ArchiveRecord[]): SearchIndex {
  const [texts, setTexts] = useState<Map<string, string>>(new Map());
  useEffect(() => {
    let active = true;
    void store.listTexts().then((all) => {
      const byRecord = new Map<string, string>();
      for (const { recordId, text } of all) byRecord.set(recordId, `${byRecord.get(recordId) ?? ''}\n${text}`);
      if (active) setTexts(byRecord);
    });
    return () => {
      active = false;
    };
  }, [records]);
  return useMemo(() => buildIndex(records, texts), [records, texts]);
}
