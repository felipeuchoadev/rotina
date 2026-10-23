// Atualiza apenas uma atividade do dia usando o horário do servidor.
// O updatedAt antigo pode vir do relógio de um celular adiantado/atrasado.
export function aplicarConclusaoRotina(valorAtual, data, atividadeId, feito, agora=Date.now()) {
  const valor=structuredClone(valorAtual&&typeof valorAtual==='object'?valorAtual:{});
  const atividades=Array.isArray(valor[data])?valor[data]:[];
  const atividade=atividades.find(x=>String(x?.id)===String(atividadeId));
  if(!atividade)return null;
  atividade.done=!!feito;
  atividade.updatedAt=agora;
  if(feito){atividade.doneDate=data;atividade.doneAt=agora;}
  else {delete atividade.doneDate;delete atividade.doneAt;}
  return valor;
}
