// Build-time: the details the notes export needs for every note key, in sheet order.
import { noteKey, problemById, sheets, url, type Sheet } from './data';

export interface ExportTarget {
  kind: 'problem' | 'topic';
  title: string;
  href: string;
  where: string;
  difficulty?: string | null;
  summary?: string;
  links?: Record<string, string>;
  topics?: string[];
  patterns?: string[];
}

/** Note key -> details, ordered as the sheets are (topic note first, then its problems). */
export function exportTargets(only?: Sheet): Record<string, ExportTarget> {
  const out: Record<string, ExportTarget> = {};
  for (const sheet of only ? [only] : sheets)
    for (const section of sheet.sections) {
      out[noteKey.topic(sheet.id, section.id)] = {
        kind: 'topic',
        title: section.title,
        href: url(`/topics/${sheet.id}/${section.id}/`),
        where: sheet.name,
      };
      for (const group of section.groups)
        for (const id of group.problemIds) {
          const key = noteKey.problem(id);
          const p = problemById.get(id);
          if (!p || out[key]) continue;
          out[key] = {
            kind: 'problem',
            title: p.title,
            href: url(`/problems/${p.id}/`),
            where: [sheet.name, section.title, group.title !== section.title ? group.title : '']
              .filter(Boolean)
              .join(' › '),
            difficulty: p.difficulty,
            summary: p.summary,
            links: p.links as Record<string, string>,
            topics: p.topics,
            patterns: p.patterns,
          };
        }
    }
  return out;
}
