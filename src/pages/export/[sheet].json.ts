// Static JSON with the details the notes export adds to each note; fetched only when exporting.
import type { APIRoute } from 'astro';
import { sheetById, sheets } from '../../lib/data';
import { exportTargets } from '../../lib/export';

export function getStaticPaths() {
  return [{ params: { sheet: 'all' } }, ...sheets.map((s) => ({ params: { sheet: s.id } }))];
}

export const GET: APIRoute = ({ params }) =>
  new Response(JSON.stringify(exportTargets(params.sheet === 'all' ? undefined : sheetById.get(params.sheet!))), {
    headers: { 'Content-Type': 'application/json' },
  });
