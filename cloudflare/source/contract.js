// Le même contrat est compilé dans la page parent et dans le Worker.
function packet_(input, previous) {
  const data = previous
    ? JSON.parse(JSON.stringify(previous))
    : { version: 'quizy-1', notions: [], exercices: [], blanc: [], alertes: [] };
  const errors = [];
  const str = (v, n = 200) => typeof v === 'string' && v.trim() && v.length <= n;
  const keys = (v, list) =>
    v &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    Object.keys(v).every((k) => list.split(' ').includes(k));
  const strings = (a, n, max) => Array.isArray(a) && a.length && a.length <= n && a.every((s) => str(s, max));
  const norm = (s) =>
    s
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}\p{Sm}\-]+/gu, '');
  if (
    !keys(input, 'version titre matiere notions exercices blanc alertes') ||
    input.version !== data.version ||
    JSON.stringify(input).length > 120000
  )
    return { data, errors: ['Format ou version incorrecte, ou réponse trop longue.'] };
  for (const k of ['titre', 'matiere']) {
    if (k in input && !str(input[k], k === 'titre' ? 120 : 40)) errors.push(k + ' invalide');
    else if (!data[k] && input[k]) data[k] = input[k];
    if (!data[k]) errors.push(k + ' manque');
  }
  if ('alertes' in input) {
    if (!Array.isArray(input.alertes) || (input.alertes.length && !strings(input.alertes, 20, 200)))
      errors.push('Alertes invalides');
    else data.alertes = [...new Set([...data.alertes, ...input.alertes])];
  }
  const banks = ['notions', 'exercices', 'blanc'];
  for (const bank of banks) {
    if (!(bank in input)) continue;
    if (!Array.isArray(input[bank])) {
      errors.push(bank + ' doit être une liste');
      continue;
    }
    const seen = new Set();
    input[bank].forEach((q, i) => {
      const bad = (msg) => errors.push(bank + ' ' + (str(q?.id, 24) ? q.id : i + 1) + ' · ' + msg);
      if (
        !str(q?.id, 24) ||
        !/^[a-z][a-z0-9_-]*$/.test(q.id) ||
        /^[a-f0-9]{8}$/.test(q.id) ||
        q.id in Object.prototype ||
        seen.has(q.id)
      )
        return bad('ID invalide ou répété');
      seen.add(q.id);
      for (const b of banks) {
        const old = data[b].find((x) => x.id === q.id);
        if (old)
          return b === bank && JSON.stringify(old) === JSON.stringify(q) ? undefined : bad('ID déjà utilisé');
      }
      if (data[bank].length >= (bank === 'notions' ? 20 : 60)) return bad('limite atteinte');
      if (!str(q.explication, 400)) return bad('explication manquante ou trop longue');
      if (bank === 'notions') {
        if (
          !keys(q, 'id libelle type attendu source explication') ||
          !['fait', 'concept', 'procedure'].includes(q.type) ||
          ![q.libelle, q.attendu, q.source].every((v) => str(v))
        )
          return bad('vérifie type, libellé, attendu et source');
      } else {
        if (!data.notions.some((n) => n.id === q.notion)) return bad('notion inconnue');
        if (
          !str(q.question, 300) ||
          !norm(q.question) ||
          [...data.exercices, ...data.blanc].some((x) => norm(x.question) === norm(q.question))
        )
          return bad('énoncé invalide ou déjà vu');
        const base = 'id notion forme question explication ';
        const valid =
          q.forme === 'qcm'
            ? bank === 'exercices' &&
              keys(q, base + 'options correct') &&
              strings(q.options, 6, 150) &&
              q.options.length >= 2 &&
              new Set(q.options.map(norm)).size === q.options.length &&
              Number.isInteger(q.correct) &&
              q.correct >= 0 &&
              q.correct < q.options.length
            : q.forme === 'ouverte'
              ? bank === 'blanc' &&
                keys(q, base + 'modele criteres') &&
                str(q.modele, 1000) &&
                strings(q.criteres, 6, 200)
              : ['rappel', 'application'].includes(q.forme) &&
                keys(q, base + 'reponses') &&
                strings(q.reponses, 10, 80);
        if (!valid) return bad('vérifie forme, réponses ou index correct à partir de zéro');
      }
      data[bank].push(q);
    });
  }
  if (!data.notions.length) errors.push('Notions manquantes');
  for (const n of data.notions) {
    for (const f of ['qcm', 'rappel', 'application'])
      if (!data.exercices.some((q) => q.notion === n.id && q.forme === f)) errors.push(n.id + ' manque ' + f);
    if (!data.blanc.some((q) => q.notion === n.id)) errors.push(n.id + ' manque contrôle');
  }
  if (JSON.stringify(data).length > 120000) errors.push('Leçon trop longue, sépare les chapitres');
  return { data, errors };
}

function packetFromQuiz_(q) {
  const { version, titre, matiere, notions, blanc, alertes } = q;
  const exercices = q.questions.map(({ id, variante, ...item }) => ({ ...item, id: variante }));
  return { version, titre, matiere, notions, blanc, alertes, exercices };
}
