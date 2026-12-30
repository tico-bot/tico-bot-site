'use strict';
(function(root){
  const scenarios={
    sa:['play','Figurinha sonora · 10 s'],sa15:['play','Som de até 15 s'],sa20:['play','Som de até 20 s'],
    s:['image','Criar figurinha'],sfundo:['image','Remover o fundo'],perfil:['user-round','Seu perfil'],
    rankativo:['trophy','Ranking do grupo'],antilink:['shield-check','Proteção contra links'],
    quiz:['gamepad-2','Jogar uma rodada'],afk:['clock-3','Avisar ausência'],
  };
  const answers=['Vênus','Marte','Júpiter','Saturno'];
  function createDemo(catalog){
    const names=new Map(),examples=[];
    for(const item of catalog.commands){
      for(const name of [item.command,...item.aliases])if(!names.has(name))names.set(name,item);
    }
    for(const [key,[icon,label]] of Object.entries(scenarios)){
      const item=names.get(key);
      if(item)examples.push({item,icon,label,value:item.examples[0]});
    }
    function complete(value){
      const token=value.trimStart().toLowerCase();
      if(!/^\/[^\s]*$/u.test(token))return [];
      const prefix=token.slice(1);
      return [...names.keys()].filter(name=>name.startsWith(prefix)).sort((a,b)=>a.length-b.length).slice(0,5)
        .map(name=>({value:'/'+name,description:names.get(name).description}));
    }
    let quiz=false,away=null,protection=false;
    function reply(raw){
      const input=raw.trim().slice(0,160);
      if(quiz&&!input.startsWith('/')){
        const i=answers.findIndex((name,n)=>[name.toLowerCase(),'abcd'[n]].includes(input.toLowerCase()));
        if(i<0)return {text:'Responda com A, B, C ou D.',choices:['A','B','C','D']};
        quiz=false;
        return {title:i===1?'🎯 ACERTOU!':'💡 RESPOSTA DA RODADA',text:'B · Marte. O óxido de ferro dá ao planeta sua cor avermelhada.',choices:['/quiz']};
      }
      const [token,...args]=input.split(/\s+/u);
      const item=token.startsWith('/')&&names.get(token.slice(1).toLowerCase());
      if(!item)return {text:'Não reconheci esse comando. Digite / para ver sugestões ou abra o catálogo.',catalog:true};
      const cmd=item.command,arg=args.join(' ');
      const help={title:'/'+cmd,text:item.description+'\n'+item.usage,catalog:true};
      if(!Object.hasOwn(scenarios,cmd)||arg&&!['afk','antilink'].includes(cmd))return help;
      quiz=false;
      switch(cmd){
        case 'quiz':
          quiz=true;
          return {title:'🎮 QUIZ · CIÊNCIA',text:'Qual planeta é conhecido como Planeta Vermelho?\n'+answers.map((a,i)=>'ABCD'[i]+' · '+a).join('\n'),choices:['A','B','C','D']};
        case 'perfil':return {title:'👤 PERFIL DO USUÁRIO',text:'Você · Nível 8\n128 mensagens · 24 comandos\n16 figurinhas · Dados fictícios'};
        case 'rankativo':return {title:'📊 RANK ATIVO',text:'🥇 Lia · 246 interações\n🥈 Você · 168 interações\n🥉 Caio · 97 interações'};
        case 'antilink':
          if(arg&&!['on','off'].includes(arg))return help;
          if(arg)protection=arg==='on';
          return {title:'🔗 ANTI-LINK',text:(protection?'Ativado · Advertir e apagar':'Desativado')+'\nNo grupo real, a configuração exige permissão de administrador.',choices:protection?['Simular link','/antilink off']:['/antilink on']};
        case 'afk':
          if(arg.toLowerCase()==='voltar'){
            const wasAway=away!==null;away=null;
            return {text:wasAway?'Você voltou. Ausência encerrada neste grupo.':'Você não está ausente neste grupo.'};
          }
          if(Array.from(arg).length>120||/[\p{Cc}\p{Cf}@]|https?:\/\/|www\.|chat\.whatsapp\.com/iu.test(arg))return help;
          away=arg;
          return {title:'💤 AUSÊNCIA',text:'Ausência ativada neste grupo por até 24 horas.'+(arg?'\nMotivo: '+arg:'')+'\nNo WhatsApp, conversar também encerra a ausência.',choices:['Simular menção','/afk voltar']};
        case 'sfundo':return {title:'IMAGEM SEM FUNDO',media:'cut',text:'Responda a uma foto com /sfundo para remover o fundo.'};
        case 's':return {title:'FIGURINHA',media:'sticker',text:'No WhatsApp, responda a uma imagem ou vídeo com /s.'};
        default:return {title:'FIGURINHA SONORA',media:'sound',text:'Responda a um vídeo com áudio usando /'+cmd+'. Limite deste modo: '+(cmd.slice(2)||10)+' segundos. Aqui você ouve um efeito local.'};
      }
    }
    function event(action){
      if(action==='Simular link'&&protection)return {author:'Caio',message:'[link de exemplo]',title:'🛡️ ANTI-LINK',text:'Neste exemplo, a mensagem seria apagada e Caio receberia uma advertência.',choices:['/antilink off']};
      if(action==='Simular menção'&&away!==null)return {author:'Lia',message:'@Você, está por aí?',title:'💤 AUSENTES NO GRUPO',text:'@Você · há 2min'+(away?' — '+away:''),choices:['/afk voltar']};
      return null;
    }
    return {examples,complete,reply,event};
  }
  if(typeof module==='object')module.exports={createDemo};else root.TicoDemo={createDemo};
})(globalThis);
