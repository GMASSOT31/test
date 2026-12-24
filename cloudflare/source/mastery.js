function sendPreparation(cred, packet, student, exam, token) {
  const me = checkAdmin_(cred),
    ids = familyIds_(me);
  if (!ids.includes(student) || typeof token !== 'string' || !/^[a-f0-9-]{36}$/.test(token))
    throw new Error('Destinataire ou envoi invalide.');
  const { data, errors } = packet_(packet);
  if (errors.length) throw new Error(errors.join(' · '));
  const existing = list_(QUIZ_PREFIX).find((q) => ownedBy_(me)(q) && q.creation === token);
  if (existing) return { id: existing.id };
  const r = defaultSrs_();
  applyPlan_(r, exam, true, Date.now());
  const quiz = validateQuiz_(
    { titre: data.titre, matiere: data.matiere, pour: [student], questions: data.exercices },
    ids,
  );
  quiz.niveau = familyStudents_(me).find((s) => s.id === student).classe;
  quiz.creation = token;
  quiz.notions = data.notions;
  quiz.blanc = data.blanc;
  quiz.version = data.version;
  quiz.alertes = data.alertes;
  quiz.questions.forEach((q, i) => {
    const { id, notion, forme } = data.exercices[i];
    Object.assign(q, { variante: id, notion, forme });
  });
  const result = save_(QUIZ_PREFIX, quiz, null, me.fam, ids);
  PropertiesService.getScriptProperties().setProperty(srsKey_(student, result.id), JSON.stringify(r));
  return result;
}

// Une seule preuve indépendante par notion et séance. Le plan express peut
// rappeler plus tôt, sans réduire le délai de confirmation durable.
function evidence_(r, q, now, ok, independent, sid) {
  const proofs = (r.proofs ||= {});
  const p = (proofs[q.notion] ||= { level: 0, history: [] });
  const first = !(p.sessions || []).includes(sid);
  if (first) p.sessions = [...(p.sessions || []), sid].slice(-16);
  const novel = !(p.seen || []).includes(q.id);
  if (novel) p.seen = [...(p.seen || []), q.id];
  const due = !p.due || p.due <= now + 5 * MIN_MS;

  p.last = q.id;
  let kind = 'entraînement';
  if (!ok) {
    p.level = Math.min(1, p.level);
    p.error = true;
    p.errors = (p.errors || 0) + 1;
    p.due = now;
    p.failed = now;
    kind = 'erreur';
  } else if (first && due) {
    if (independent && (!p.failed || now - p.failed >= 3600000)) {
      kind = q.forme;
      if (p.level < 2) p.level = 2;
      else if (now - p.at >= DAY_MS && p.form !== q.forme && p.variant !== q.id && (p.level < 3 || novel)) {
        p.level = Math.min(4, p.level + 1);
      }
      p.error = false;
      p.at = now;
      p.form = q.forme;
      p.variant = q.id;
      p.due = dueFor_(r, p.level, now);
    } else if (!p.error && !p.level) {
      p.level = 1;
      p.due = dueFor_(r, 1, now);
      kind = 'découverte';
    }
  }
  p.history = [...p.history, [now, kind, q.id, p.level]].slice(-16);
  return proofs;
}

function startMock(classe, pseudo, pin, id) {
  return withSrs_(classe, pseudo, pin, id, (r, quiz) => {
    if (!quiz.blanc) throw new Error('Contrôle inaccessible.');
    if (!r.mock) {
      const used = r.used || [];
      const ids = quiz.notions.map((n) => {
        const pool = quiz.blanc.filter((q) => q.notion === n.id);
        return (pool.find((q) => !used.includes(q.id)) || pool[0]).id;
      });
      r.mock = {
        token: Utilities.getUuid(),
        ids,
        repeated: ids.filter((id) => used.includes(id)),
        seen: ids.some((id) => used.includes(id)),
      };
      r.used = [...new Set([...used, ...ids])];
    }
    const { token, ids, seen } = r.mock;
    return { token, seen, questions: ids.map((id) => quiz.blanc.find((q) => q.id === id).question) };
  });
}

function submitMock(classe, pseudo, pin, id, token, answers, opId) {
  return withSrs_(classe, pseudo, pin, id, (r, quiz, now) => {
    if (r.report?.token === token && token) return { ...r.report, proofs: r.proofs };
    if (
      !quiz.blanc ||
      !r.mock ||
      r.mock.token !== token ||
      !Array.isArray(answers) ||
      answers.length !== r.mock.ids.length ||
      answers.some((a) => typeof a !== 'string' || a.length > 1000)
    )
      throw new Error('Contrôle invalide.');
    const rows = r.mock.ids.map((id, i) => {
      const q = quiz.blanc.find((x) => x.id === id);
      const ok = q.modele ? null : recallMatches_(answers[i], q.reponses);
      if (ok === false) evidence_(r, q, now, false, false, token);
      if (ok === true && !(r.mock.repeated || []).includes(id))
        evidence_(r, { ...q, forme: 'contrôle' }, now, true, true, token);
      return {
        question: q.question,
        notion: q.notion,
        answer: answers[i],
        ok,
        correction:
          (q.modele ? q.modele + ' · ' + q.criteres.join(' · ') : q.reponses.join(' / ')) +
          ' — ' +
          q.explication,
      };
    });
    r.report = { token, rows, date: now, seen: r.mock.seen };
    rememberOpSrs_(r, opId);
    delete r.mock;
    return { ...r.report, proofs: r.proofs };
  });
}

// Seule la banque réservée peut être étendue après la première attribution.
function extendMock(cred, id, patch) {
  const me = checkAdmin_(cred),
    store = PropertiesService.getScriptProperties();
  if (typeof id !== 'string' || !/^[a-z0-9-]{1,60}$/.test(id)) throw new Error('Leçon invalide.');
  const q = getItem_(store, QUIZ_PREFIX, id);
  if (!patch || Object.keys(patch).some((k) => !['version', 'blanc', 'alertes'].includes(k)))
    throw new Error('Retourne uniquement le contrôle.');
  if (!q?.notions || !ownedBy_(me)(q)) throw new Error('Leçon inaccessible.');
  const { data, errors } = packet_(patch, packetFromQuiz_(q));
  if (
    errors.length ||
    !q.notions.every((n) => data.blanc.slice(q.blanc.length).some((t) => t.notion === n.id))
  )
    throw new Error(errors.join(' · ') || 'Il faut une question inédite par notion.');
  q.blanc = data.blanc;
  putItem_(store, QUIZ_PREFIX, id, q);
  return true;
}
