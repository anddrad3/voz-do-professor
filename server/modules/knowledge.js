import { settings } from './settings.js';
export const reasonLabels = {
  citation: 'Citação conferida',
  citedBy: 'Citado por',
  topic: 'Palavra-chave comum',
  author: 'Autoria coincidente',
  period: 'Período em comum',
  area: 'Mesma área',
  source: 'Fonte citada em comum',
  concept: 'Afinidade conceitual sugerida',
};
export function concepts(words) {
  const taxonomy = [
    ['educação pública', /ensino|escol|instrucao|educa|docenc|magisterio/],
    ['direitos e sociedade', /cidadania|igualdade|direito|escrav|abolicao/],
    ['currículo e didática',/curricul|didatic|plano de aula|planejamento pedagog|metodologia de ensino/],
    ['saúde de professores',/saude mental|ansiedade|burnout|esgotamento|adoecimento/],
    ['educação inclusiva',/inclusao|inclusiv|acessibilidade|autis|deficiencia|educacao especial/],
    ['alfabetização',/alfabetiz|letramento|leitura e escrita/],
    ['formação pedagógica',/formacao docente|formacao de professor|licenciatura|estagio docente/],
    ['tecnologia educacional',/plataforma digital|tecnolog|inteligencia artificial|informatica/],
    ['educação e desigualdade',/discriminacao|desigualdade|racismo|equidade|vulnerabilidade/],
    ['avaliação escolar',/avaliacao|aprendizagem|desempenho|rendimento escolar/],
    ['história e memória',/histor|memoria|arquiv|documental|patrimonio/],
    ['educação e cidadania',/republic|constituicao|cidadania|participacao social/],
    ['trabalho docente', /salari|piso|carreira|docente|trabalh/],
  ];
  return taxonomy.filter(([, re]) => re.test(words)).map(([name]) => name);
}
const read = (row) => {
  const d = JSON.parse(row.data);
  return {
    id: row.id,
    title: d.title,
    area: d.area,
    authors: d.authors || [],
    summary: d.summary.slice(0, 350),
    url: d.url,
    kind: d.kind,
    date: d.date || d.period || '',
    updatedAt: new Date(row.reviewed).toISOString(),
  };
};
export function knowledge(db, key, { type = 'all', page = 1 } = {}) {
  const f = settings(db).features;
  if (!f.academic || !f.knowledge) return null;
  const find = db.prepare(
    "SELECT id,data,reviewed FROM academic_entries WHERE id=? AND status='approved' AND (? OR kind<>'Fonte histórica')",
  );
  const doc = (id) => find.get(id, Number(f.archive));
  const root = doc(key);
  if (!root) return null;
  // Fetch one neighborhood, not the full document corpus. Citations are declared and checked by the moderator.
  const rows = db
    .prepare(
      `WITH related(other,reason,detail,rank) AS (
 SELECT term,'citation','',0 FROM academic_terms WHERE entry_id=$key AND kind='citation'
 UNION ALL SELECT entry_id,'citedBy','',1 FROM academic_terms WHERE term=$key AND kind='citation'
 UNION ALL SELECT b.entry_id,CASE a.kind WHEN 'citation' THEN 'source' ELSE a.kind END,a.term,
 CASE a.kind WHEN 'citation' THEN 2 WHEN 'topic' THEN 3 WHEN 'author' THEN 4 WHEN 'concept' THEN 5 WHEN 'period' THEN 6 ELSE 7 END
 FROM academic_terms a JOIN academic_terms b ON b.term=a.term AND b.kind=a.kind
 WHERE a.entry_id=$key AND b.entry_id<>$key AND (a.kind<>'citation' OR EXISTS(SELECT 1 FROM academic_entries c WHERE c.id=a.term AND c.status='approved' AND ($archive OR c.kind<>'Fonte histórica')))
 ) SELECT other,json_group_array(json_object('type',reason,'detail',detail)) reasons,min(rank) priority
 FROM related JOIN academic_entries e ON e.id=other WHERE e.status='approved' AND ($archive OR e.kind<>'Fonte histórica')
 AND ($type='all' OR reason=$type OR ($type='citation' AND reason='citedBy'))
 GROUP BY other ORDER BY priority,count(*) DESC,other LIMIT 13 OFFSET $offset`,
    )
    .all({ key, archive: Number(f.archive), type, offset: (page - 1) * 12 });
  const nodes = [read(root)],
    edges = [];
  const meta = JSON.parse(root.data);
  const display = (term) =>
    [...meta.keywords, ...(meta.authors || []), meta.period, meta.area].find(
      (v) =>
        v &&
        v
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .trim()
          .toLowerCase() === term,
    ) || term;
  for (const row of rows.slice(0, 12)) {
    nodes.push(read(doc(row.other)));
    const reasons = JSON.parse(row.reasons)
      .sort(
        (x, y) =>
          Object.keys(reasonLabels).indexOf(x.type) - Object.keys(reasonLabels).indexOf(y.type),
      )
      .map(({ type, detail }) => ({
        type,
        label: reasonLabels[type],
        detail: type === 'source' ? read(doc(detail)).title : display(detail),
      }));
    edges.push({ from: key, to: row.other, reasons });
  }
  return { nodes, edges, more: rows.length > 12, page };
}
