// Argument : chemin absolu du dossier cloudflare de la version de repli déjà compilée.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { makeWorldCf, ADM, LEO } = require('../../tests/harness');
const w = makeWorldCf();
const fallback = require(process.argv[2] + '/src/core.js');
const auth = [LEO.classe, LEO.pseudo, LEO.pin];
w.run('adminData', ADM);
const student = w.run('saveStudent', ADM, LEO).id;
const old = w.run('saveQuiz', ADM, {titre:'Ancienne',pour:[student],questions:[{question:'Deux plus deux ?',reponses:['4']}]}).id;
const packet = {
  version:'quizy-1',titre:'Respect de la réserve',matiere:'Calcul',
  notions:[{id:'n1',type:'procedure',libelle:'Addition',attendu:'Additionner',source:'p1',explication:'Somme'}],
  exercices:['qcm','rappel','application'].map((forme,i)=>({
    id:'a'+i,notion:'n1',forme,question:i+' + 1 ?',explication:'Ajouter un.',
    ...(i ? {reponses:[String(i+1)]} : {options:['1','2'],correct:0})
  })),
  blanc:[{id:'t1',notion:'n1',forme:'application',question:'Exercice réservé 9 + 2 ?',reponses:['11'],explication:'Ajouter deux.'}]
};
const id = w.run('sendPreparation',ADM,packet,student,'',randomUUID()).id;
const invite = w.run('createQuizInvitation',ADM,'quiz',id,'Invité test','');
const guest = ['@invitation',...invite.link.split('.')];
for (const args of [auth,guest]) {
  const data=w.run('getStudentData',...args);
  assert(data.quizzes.some(q=>q.id===id));
  assert(!JSON.stringify(data).includes('Exercice réservé'));
}
const mock = w.run('startMock',...auth,id);
const before = w.core.store.getProperties();
const back = fallback.createCore({sql:w.sql,env:{}}).app;
for (const args of [auth,guest]) {
  const data=back.getStudentData(...args);
  assert(!data.quizzes.some(q=>q.id===id));
  assert(!JSON.stringify(data).includes('Exercice réservé'));
  assert.throws(()=>back.setLessonPlan(...args,id,'',true));
}
assert(back.getStudentData(...auth).quizzes.some(q=>q.id===old));
assert.throws(()=>back.saveQuiz(ADM,{id,titre:'Essai',questions:[{question:'Un ?',reponses:['1']}]}));
const reopened=w.reopen();
assert.deepEqual(reopened.store.getProperties(),before);
const after=reopened.app;
assert.deepEqual(after.startMock(...auth,id),mock);
assert.equal(after.getStudentData(...auth).quizzes.find(q=>q.id===id).questions.length,3);
console.log('OK repli isolé, anciens accès, élève, invité, édition bloquée et reprise du blanc');
