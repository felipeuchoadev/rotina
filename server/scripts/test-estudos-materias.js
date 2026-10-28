import fs from 'node:fs';
import assert from 'node:assert/strict';

const html = fs.readFileSync(new URL('../../app/disciplina-v3.html', import.meta.url), 'utf8');
const inicio = html.indexOf('function chaveMateria');
const fim = html.indexOf('function renderEstudos', inicio);
assert.ok(inicio >= 0 && fim > inicio, 'Funções de matérias não encontradas no HTML');

const trecho = html.slice(inicio, fim);
const S = {
  materias: [
    { id:'hist-1', nome:'História', conteudos:[{ id:'cont-1', nome:'A História do Brasil até\n1500', done:false, tempoMs:1000 }] },
    { id:'hist-2', nome:' história ', conteudos:[
      { id:'cont-2', nome:'A História do Brasil até\n1500', done:true, tempoMs:2000 },
      { id:'cont-3', nome:'Brasil Colônia', done:false, tempoMs:0 },
    ] },
    { id:'mat-1', nome:'Matemática', grupos:[{id:'funcoes',nome:'Funções – ESA'}], conteudos:[
      {id:'mat-c1',grupoId:'funcoes',nome:'3 Funções',done:false},
      {id:'mat-c2',grupoId:'funcoes',parentId:'mat-c1',nome:'3.1 Noção intuitiva de função',done:true},
      {id:'mat-c3',grupoId:'funcoes',parentId:'mat-c1',nome:'3.2 Domínio e imagem',done:false},
    ] },
  ],
  estudoSemana: { seg:['hist-1','hist-2','mat-1'] },
  estudoLogs: [{ materiaId:'hist-2', conteudos:['cont-2','cont-3'] }],
};
const salvos = [];
const api = new Function('S', 'save', 'uid', `${trecho}; return { chaveConteudo, gruposMateria, conteudosMateria, filhosConteudo, folhasConteudo, folhasDoNo, progressoConteudos, caminhoConteudo, conteudosOrdenados, consolidarMateriasDuplicadas, montarSelecaoEstudo, dividirTempoEstudo };`)(S, chave=>salvos.push(chave), ()=>`id-${Math.random()}`);

assert.notEqual(api.chaveConteudo('A História do Brasil até\n1500'), api.chaveConteudo('A História do Brasil até'));
assert.equal(api.consolidarMateriasDuplicadas(), true);
assert.equal(S.materias.length, 2, 'Matérias iguais devem virar um único bloco');
assert.equal(api.gruposMateria(S.materias[0]).length, 1, 'Conteúdos antigos devem entrar em uma pasta geral');
assert.equal(api.gruposMateria(S.materias[0])[0].nome, 'Conteúdos gerais');
assert.equal(S.materias[0].conteudos.length, 2, 'Conteúdos diferentes precisam ser preservados');
assert.equal(S.materias[0].conteudos[0].nome, 'A História do Brasil até\n1500', 'Quebra de linha deve permanecer no mesmo conteúdo');
assert.equal(S.materias[0].conteudos[0].done, true, 'Progresso da duplicata deve ser preservado');
assert.equal(S.materias[0].conteudos[0].tempoMs, 2000, 'Maior tempo registrado deve ser preservado sem somar duplicação');
assert.deepEqual(S.estudoSemana.seg, ['hist-1','mat-1'], 'Agenda deve apontar uma única vez para a matéria consolidada');
assert.equal(api.gruposMateria(S.materias[1])[0].nome, 'Funções – ESA', 'Conteúdos principais existentes devem ser preservados');
assert.equal(api.folhasConteudo(S.materias[1],'funcoes').length, 2, 'Somente assuntos finais devem ser estudáveis');
assert.equal(api.folhasDoNo(S.materias[1],S.materias[1].conteudos[0]).length, 2, 'Um assunto deve aceitar subassuntos recursivos');
assert.deepEqual(api.progressoConteudos(api.folhasConteudo(S.materias[1],'funcoes')), {total:2,done:1,pct:50});
assert.equal(api.caminhoConteudo(S.materias[1],S.materias[1].conteudos[1]), '3 Funções → 3.1 Noção intuitiva de função');
assert.deepEqual(api.conteudosOrdenados(S.materias[1],'funcoes').map(x=>x.nivel), [0,1,1], 'A ordem e a profundidade da árvore devem ser preservadas');
assert.equal(S.estudoLogs[0].materiaId, 'hist-1', 'Sessão deve continuar vinculada à matéria consolidada');
assert.deepEqual(S.estudoLogs[0].conteudos, ['cont-1','cont-3'], 'Conteúdos da sessão devem continuar vinculados');
const selecao=api.montarSelecaoEstudo(['hist-1'],[
  {materiaId:'hist-1',conteudoId:'cont-1'},
  {materiaId:'hist-1',conteudoId:'cont-3'},
  {materiaId:'mat-1',conteudoId:'mat-c3'},
]);
assert.deepEqual(selecao.materiaIds,['hist-1','mat-1'],'uma sessão pode registrar várias matérias');
assert.deepEqual(selecao.conteudos,['cont-3','mat-c3'],'assuntos pendentes de matérias distintas são aceitos sem gerar XP repetido para revisão');
assert.deepEqual(selecao.conteudoNomes,['Conteúdos gerais → A História do Brasil até\n1500','Conteúdos gerais → Brasil Colônia','Funções – ESA → 3 Funções → 3.2 Domínio e imagem']);
assert.equal(selecao.topicos[0].jaConcluido,true,'a sessão pode registrar revisão de assunto já concluído');
assert.deepEqual(api.montarSelecaoEstudo([],[]).materiaIds,[],'sessão sem seleção também é válida');
assert.deepEqual(api.dividirTempoEstudo(101,3),[34,34,33],'todo o tempo ativo da sessão é distribuído sem arredondamento perdido');
assert.deepEqual(api.dividirTempoEstudo(100,0),[],'sessão sem assunto mantém seu tempo apenas no registro geral');
assert.deepEqual(salvos.sort(), ['estudo:logs','estudo:materias','estudo:semana']);
assert.match(html, /Conteúdos principais \/ pastas/);
assert.match(html, /startSession\('estudo',d,null,null\)/, 'o cronômetro começa sem matéria ou conteúdo pré-selecionado');
assert.match(html, /data-estudo-materia/);
assert.match(html, /data-estudo-topico/);
assert.match(html, /você registra uma ou várias matérias e assuntos/i);
assert.doesNotMatch(html, /function escolherGrupoEstudo/);
assert.match(html, /data-toggle-group/);
assert.match(html, /data-add-sub/);
assert.match(html, /data-add-sub=.*study-tree-node-caret/, 'A seta da gaveta interna deve vir à direita do botão de adicionar');
assert.doesNotMatch(html, /mini-caret/, 'A seta antiga não pode continuar à esquerda do assunto');
assert.match(html, /materia-editor-add-sub/);
assert.match(html, /＋ Adicionar subassunto/);
assert.match(html, /item\.dataset\.parentId/);
assert.match(html, /Opcional: marque uma ou várias matérias/);
assert.match(html, /const assuntos=folhasConteudo\(m\)/, 'a seleção pós-sessão oferece assuntos de todas as matérias, inclusive revisão');
assert.doesNotMatch(html, /nomesGrupo\.has\(chaveG\).*Esse conteúdo principal está repetido/, 'Pastas internas homônimas não podem bloquear nem apagar uma edição longa');
assert.doesNotMatch(html, /gruposPorNome\.get\(chaveG\)/, 'Pastas internas homônimas não podem ser unidas automaticamente');
assert.match(html, /Nomes iguais são válidos/, 'Cada pasta repetida deve manter identidade e posição próprias');
assert.match(html, /_sheetDraftDirty=true; _sheetSaveIntent=false; salvarRascunhoSheet\(\)/, 'A edição completa deve virar rascunho antes de qualquer validação');
assert.match(html, /while\(lista\.children\.length<bloco\.itens\.length\)addConteudo/, 'O editor deve recriar todas as linhas de um rascunho legado antes de restaurar valores');
assert.doesNotMatch(html, /Assunto repetido em/, 'Assuntos com o mesmo texto devem ser aceitos exatamente como digitados');
assert.doesNotMatch(html, /Há um subassunto repetido/, 'Subassuntos repetidos também devem ser aceitos quando intencionais');
assert.match(html, /await save\('estudo:materias'\)/, 'O modal só pode fechar depois que os subassuntos forem gravados');
assert.match(html, /\$\('#matSave'\)\.onclick=async/, 'O editor completo deve aguardar a confirmação do salvamento');
assert.match(html, /Não foi possível confirmar o salvamento\. Seu rascunho foi preservado\./, 'Falha de gravação deve manter o rascunho do editor');
assert.match(html, /if\(r\?\.ignorada\).*versaoConfirmada/s, 'Conflito entre celular e PC deve reenviar a edição recém-confirmada');
assert.match(html, /offQueue\(\)\.some\(item=>item\.chave===chave\)/, 'Sync remoto não pode apagar uma edição local ainda pendente');
assert.match(html, /html\.modal-open \.nav\{pointer-events:none!important;\}/, 'A barra inferior não pode receber o fim do gesto de rolagem de um modal');
assert.match(html, /if\(\$\('#overlay'\)\?\.classList\.contains\('show'\)\)\{e\.preventDefault\(\);e\.stopPropagation\(\);return;\}go\(b\.dataset\.tab\)/, 'Botões de aba precisam ignorar qualquer toque residual enquanto a sheet está aberta');
assert.match(html, /chave==='estudo:materias'&&\$\('#matGrupos'\)/, 'Sincronização não pode trocar uma matéria desde o instante em que o editor é aberto');
assert.match(html, /S\.materias\.splice\(indiceAtual,1,nova\)/, 'Salvar deve substituir a matéria atual por id, sem depender da referência capturada ao abrir');
assert.match(html, /renderizarSyncPendente/, 'Uma sincronização adiada por campo focado deve renderizar assim que possível');
assert.match(html, /item\.classList\.toggle\('is-sub',nivel>0\)/, 'O editor móvel deve identificar visualmente cada subassunto');
assert.match(html, /`SUB \$\{nivel\}`/, 'O nível do subassunto deve permanecer visível no celular');
assert.match(html, /const duplicadasCorrigidas=false/, 'Abrir Estudos nunca pode consolidar ou reorganizar estruturas automaticamente');
assert.match(html, /function snapshotMateriaEstrutura\(\)/, 'O rascunho deve guardar a árvore completa, não apenas textos soltos');
assert.match(html, /materiaEstrutura:snapshotMateriaEstrutura\(\)/, 'A hierarquia precisa ser persistida junto ao rascunho automático');
assert.match(html, /item\.parentId\|\|''/, 'A recuperação deve restaurar o vínculo de cada subassunto com seu pai');
assert.match(html, /new MutationObserver\(registrar\)/, 'Adicionar ou remover nós deve atualizar o rascunho mesmo sem digitação posterior');
assert.match(html, /if\(!edit&&!podeExecutarDia\(dia,true,'ESTUDOS'\)\)/, 'O modo de edição precisa permitir selecionar os outros dias para planejar matérias');
assert.match(html, /if\(!podeExecutarDia\(sess\.dia\)\) return closeSheet\(\)/, 'A edição de dias passados/futuros não pode liberar execução retroativa ou antecipada de sessões');

console.log('ESTUDOS_MATERIAS_TEST=OK');
